import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getGenerator } from "@/lib/ai";
import { aiEnabled } from "@/lib/env";
import type { ChunkInput, SpaceInfo, TopicMaterial } from "@/lib/ai/types";
import { chunkPages } from "@/lib/ingest/chunk";
import { extractPages, ParseError, type FileKind } from "@/lib/ingest/parse";
import { readUpload } from "@/lib/storage";
import { packsFor } from "@/lib/offline/packs";

const STALE_MS = 10 * 60 * 1000;
export const PACK_TYPE = "pack";

async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

/** Queue a kit build, reusing an in-flight job for the same space. */
export async function queueBuildKit(spaceId: string) {
  const db = await getDb();
  const [existing] = await db
    .select()
    .from(schema.generationJobs)
    .where(and(eq(schema.generationJobs.prepSpaceId, spaceId), inArray(schema.generationJobs.status, ["queued", "running"])))
    .limit(1);
  if (existing && Date.now() - existing.updatedAt.getTime() < STALE_MS) return { job: existing, reused: true };
  if (existing) await markStale(existing.id);
  const [job] = await db.insert(schema.generationJobs).values({ prepSpaceId: spaceId, kind: "build_kit" }).returning();
  await db.update(schema.prepSpaces).set({ status: "generating" }).where(eq(schema.prepSpaces.id, spaceId));
  return { job, reused: false };
}

async function markStale(jobId: string) {
  const db = await getDb();
  await db
    .update(schema.generationJobs)
    .set({ status: "failed", error: "The job was interrupted (server restarted). Please retry.", updatedAt: new Date() })
    .where(eq(schema.generationJobs.id, jobId));
}

/** Read a job, failing it if it has been silent for too long. */
export async function readJob(jobId: string) {
  const db = await getDb();
  const [job] = await db.select().from(schema.generationJobs).where(eq(schema.generationJobs.id, jobId)).limit(1);
  if (job && (job.status === "running" || job.status === "queued") && Date.now() - job.updatedAt.getTime() > STALE_MS) {
    await markStale(job.id);
    await db.update(schema.prepSpaces).set({ status: "failed" }).where(eq(schema.prepSpaces.id, job.prepSpaceId));
    return { ...job, status: "failed" as const, error: "The job was interrupted. Please retry." };
  }
  return job ?? null;
}

/** Parse + chunk one uploaded document. */
export async function processDocument(docId: string) {
  const db = await getDb();
  const [doc] = await db.select().from(schema.documents).where(eq(schema.documents.id, docId)).limit(1);
  if (!doc || !doc.storagePath) return;
  await db.update(schema.documents).set({ status: "processing", error: null }).where(eq(schema.documents.id, docId));
  try {
    const bytes = await readUpload(doc.storagePath);
    const kind = (doc.fileType === "paste" ? "txt" : doc.fileType) as FileKind;
    const pages = await extractPages(kind, bytes);
    const drafts = chunkPages(pages);
    await db.delete(schema.chunks).where(eq(schema.chunks.documentId, docId));
    if (drafts.length) {
      await db.insert(schema.chunks).values(drafts.map((c) => ({ ...c, documentId: docId, prepSpaceId: doc.prepSpaceId })));
    }
    await db
      .update(schema.documents)
      .set({ status: "ready", pageCount: pages.length && pages[0].page !== null ? pages.length : null })
      .where(eq(schema.documents.id, docId));
  } catch (err) {
    const message = err instanceof ParseError ? err.message : `Could not read this file (${err instanceof Error ? err.message : "unknown error"}).`;
    await db.update(schema.documents).set({ status: "failed", error: message }).where(eq(schema.documents.id, docId));
  }
}

async function addPacks(spaceId: string, space: SpaceInfo) {
  const db = await getDb();
  for (const pack of packsFor(space)) {
    const [doc] = await db
      .insert(schema.documents)
      .values({ prepSpaceId: spaceId, fileName: pack.name, fileType: PACK_TYPE, status: "ready", sizeBytes: pack.text.length })
      .returning();
    const drafts = chunkPages([{ page: null, text: pack.text }]);
    await db.insert(schema.chunks).values(drafts.map((c) => ({ ...c, documentId: doc.id, prepSpaceId: spaceId })));
  }
}

export async function runBuildKit(jobId: string, userId: string) {
  const db = await getDb();
  const [job] = await db.select().from(schema.generationJobs).where(eq(schema.generationJobs.id, jobId)).limit(1);
  if (!job) return;
  const spaceId = job.prepSpaceId;
  const progress = async (p: number, stage: string) => {
    await db
      .update(schema.generationJobs)
      .set({ progress: Math.round(p), stage, status: "running", updatedAt: new Date() })
      .where(eq(schema.generationJobs.id, jobId));
  };

  try {
    const gen = getGenerator();
    const ctx = { userId };
    const [space] = await db.select().from(schema.prepSpaces).where(eq(schema.prepSpaces.id, spaceId)).limit(1);
    if (!space) throw new Error("Prep Space was deleted.");
    const info: SpaceInfo = { title: space.title, goalType: space.goalType, context: space.context };

    // 1. Process pending uploads
    await progress(3, "Reading your material");
    const pending = await db
      .select()
      .from(schema.documents)
      .where(and(eq(schema.documents.prepSpaceId, spaceId), eq(schema.documents.status, "uploaded")));
    for (const [i, d] of pending.entries()) {
      await progress(3 + (i / Math.max(1, pending.length)) * 17, `Reading ${d.fileName}`);
      await processDocument(d.id);
    }

    // 2. Decide what to generate from
    let docs = await db
      .select()
      .from(schema.documents)
      .where(and(eq(schema.documents.prepSpaceId, spaceId), eq(schema.documents.status, "ready")));
    const userDocs = docs.filter((d) => d.fileType !== PACK_TYPE);
    if (userDocs.length && docs.length !== userDocs.length) {
      // the learner has real material now: drop the starter packs
      await db.delete(schema.documents).where(and(eq(schema.documents.prepSpaceId, spaceId), eq(schema.documents.fileType, PACK_TYPE)));
      docs = userDocs;
    }
    if (!docs.length && !aiEnabled()) {
      await addPacks(spaceId, info);
      docs = await db
        .select()
        .from(schema.documents)
        .where(and(eq(schema.documents.prepSpaceId, spaceId), eq(schema.documents.status, "ready")));
    }
    const docById = new Map(docs.map((d) => [d.id, d]));
    const chunkRows = docs.length
      ? await db
          .select()
          .from(schema.chunks)
          .where(inArray(schema.chunks.documentId, docs.map((d) => d.id)))
          .orderBy(asc(schema.chunks.documentId), asc(schema.chunks.ordinal))
      : [];
    // keep document upload order
    const docOrder = new Map(docs.map((d, i) => [d.id, i]));
    chunkRows.sort((a, b) => docOrder.get(a.documentId)! - docOrder.get(b.documentId)! || a.ordinal - b.ordinal);
    const chunks: ChunkInput[] = chunkRows.map((c) => ({
      id: c.id,
      content: c.content,
      fileName: docById.get(c.documentId)?.fileName ?? "material",
      page: c.page,
      section: c.section,
    }));
    const packChunkIds = new Set(chunkRows.filter((c) => docById.get(c.documentId)?.fileType === PACK_TYPE).map((c) => c.id));
    const chunkById = new Map(chunks.map((c) => [c.id, c]));

    // 3. Topic map
    await progress(22, chunks.length ? "Mapping topics" : "Planning topics for your goal");
    const topicDrafts = await gen.topics(ctx, info, chunks);

    await progress(30, "Clearing the previous kit");
    await db.delete(schema.topics).where(eq(schema.topics.prepSpaceId, spaceId));
    await db
      .delete(schema.flashcards)
      .where(and(eq(schema.flashcards.prepSpaceId, spaceId), eq(schema.flashcards.isUserCreated, false)));

    const insertedTopics = await db
      .insert(schema.topics)
      .values(
        topicDrafts.map((t, i) => ({
          prepSpaceId: spaceId,
          name: t.name,
          summary: t.summary,
          priority: t.priority,
          position: i,
          isGeneral: t.isGeneral || (t.chunkIds.length > 0 && t.chunkIds.every((id) => packChunkIds.has(id))),
        })),
      )
      .returning();
    const links = insertedTopics.flatMap((t, i) => topicDrafts[i].chunkIds.filter((id) => chunkById.has(id)).map((chunkId) => ({ topicId: t.id, chunkId })));
    if (links.length) await db.insert(schema.topicChunks).values(links).onConflictDoNothing();

    // 4. Per-topic breakdown + flashcards
    const perTopic = Math.min(10, Math.max(4, Math.ceil(36 / insertedTopics.length)));
    let done = 0;
    await progress(34, "Writing breakdowns and flashcards");
    await mapLimit(insertedTopics, 4, async (topic, i) => {
      const draft = topicDrafts[i];
      const topicChunks = draft.chunkIds.map((id) => chunkById.get(id)).filter((c): c is ChunkInput => !!c);
      const b = await gen.breakdown(ctx, info, draft, topicChunks);
      await db
        .update(schema.topics)
        .set({ summary: b.summary || topic.summary, explanation: b.explanation, pitfalls: b.pitfalls, examples: b.examples })
        .where(eq(schema.topics.id, topic.id));
      if (b.keyPoints.length) {
        await db.insert(schema.keyPoints).values(
          b.keyPoints.map((k) => ({ topicId: topic.id, prepSpaceId: spaceId, content: k.content, importance: k.importance, sourceChunkIds: k.sourceIds.filter((id) => chunkById.has(id)) })),
        );
      }
      const material: TopicMaterial = {
        id: topic.id,
        name: topic.name,
        summary: b.summary,
        isGeneral: topic.isGeneral,
        keyPoints: b.keyPoints.map((k) => k.content),
        chunks: topicChunks,
      };
      const cards = await gen.flashcards(ctx, info, material, perTopic);
      if (cards.length) {
        await db.insert(schema.flashcards).values(
          cards.map((c) => ({
            prepSpaceId: spaceId,
            topicId: topic.id,
            type: c.type,
            front: c.front,
            back: c.back,
            difficulty: c.difficulty,
            sourceChunkIds: c.sourceIds.filter((id) => chunkById.has(id)),
          })),
        );
      }
      done++;
      await progress(34 + (done / insertedTopics.length) * 56, `Built ${done} of ${insertedTopics.length} topics`);
    });

    // 5. Overview
    await progress(93, "Writing your overview");
    const overview = await gen.overview(
      ctx,
      info,
      topicDrafts.map((t) => ({ name: t.name, summary: t.summary })),
      chunks,
    );
    await db.update(schema.prepSpaces).set({ overview, status: "ready" }).where(eq(schema.prepSpaces.id, spaceId));
    await db
      .update(schema.generationJobs)
      .set({ status: "succeeded", progress: 100, stage: "Your kit is ready", updatedAt: new Date() })
      .where(eq(schema.generationJobs.id, jobId));
  } catch (err) {
    console.error("[build_kit]", err);
    const message = err instanceof Error ? err.message : "Generation failed";
    await db
      .update(schema.generationJobs)
      .set({ status: "failed", error: message, updatedAt: new Date() })
      .where(eq(schema.generationJobs.id, jobId));
    const left = await db.select({ id: schema.topics.id }).from(schema.topics).where(eq(schema.topics.prepSpaceId, spaceId)).limit(1);
    await db.update(schema.prepSpaces).set({ status: left.length ? "ready" : "failed" }).where(eq(schema.prepSpaces.id, spaceId));
  }
}
