import { and, asc, count, desc, eq, inArray, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { TopicMaterial } from "@/lib/ai/types";
import { PACK_TYPE } from "@/lib/kit/pipeline";

export type SourceInfo = { chunkId: string; label: string; isGeneral: boolean; excerpt: string };

/** chunkId → human citation ("notes.pdf · p. 4 · Hooks"). */
export async function getSourceMap(spaceId: string): Promise<Map<string, SourceInfo>> {
  const db = await getDb();
  const rows = await db
    .select({
      id: schema.chunks.id,
      page: schema.chunks.page,
      section: schema.chunks.section,
      content: schema.chunks.content,
      fileName: schema.documents.fileName,
      fileType: schema.documents.fileType,
    })
    .from(schema.chunks)
    .innerJoin(schema.documents, eq(schema.documents.id, schema.chunks.documentId))
    .where(eq(schema.chunks.prepSpaceId, spaceId));
  return new Map(
    rows.map((r) => [
      r.id,
      {
        chunkId: r.id,
        label: [r.fileName, r.page ? `p. ${r.page}` : null, r.section].filter(Boolean).join(" · "),
        isGeneral: r.fileType === PACK_TYPE,
        excerpt: r.content.length > 320 ? r.content.slice(0, 320) + "…" : r.content,
      },
    ]),
  );
}

/** Topics with their chunks and key points — the input for quizzes and mock sessions. */
export async function loadTopicMaterials(spaceId: string, topicIds?: string[]): Promise<TopicMaterial[]> {
  const db = await getDb();
  const topicRows = await db
    .select()
    .from(schema.topics)
    .where(
      topicIds?.length
        ? and(eq(schema.topics.prepSpaceId, spaceId), inArray(schema.topics.id, topicIds))
        : eq(schema.topics.prepSpaceId, spaceId),
    )
    .orderBy(asc(schema.topics.priority), asc(schema.topics.position));
  if (!topicRows.length) return [];
  const ids = topicRows.map((t) => t.id);
  const [links, kps] = await Promise.all([
    db
      .select({
        topicId: schema.topicChunks.topicId,
        id: schema.chunks.id,
        content: schema.chunks.content,
        page: schema.chunks.page,
        section: schema.chunks.section,
        ordinal: schema.chunks.ordinal,
        fileName: schema.documents.fileName,
      })
      .from(schema.topicChunks)
      .innerJoin(schema.chunks, eq(schema.chunks.id, schema.topicChunks.chunkId))
      .innerJoin(schema.documents, eq(schema.documents.id, schema.chunks.documentId))
      .where(inArray(schema.topicChunks.topicId, ids))
      .orderBy(asc(schema.chunks.ordinal)),
    db
      .select()
      .from(schema.keyPoints)
      .where(inArray(schema.keyPoints.topicId, ids))
      .orderBy(desc(schema.keyPoints.importance)),
  ]);
  return topicRows.map((t) => ({
    id: t.id,
    name: t.name,
    summary: t.summary,
    isGeneral: t.isGeneral,
    keyPoints: kps.filter((k) => k.topicId === t.id).map((k) => k.content),
    chunks: links
      .filter((l) => l.topicId === t.id)
      .map((l) => ({ id: l.id, content: l.content, page: l.page, section: l.section, fileName: l.fileName })),
  }));
}

export type TopicReadiness = {
  id: string;
  name: string;
  priority: number;
  readiness: number | null; // 0..1
  cards: { total: number; reviewed: number; due: number };
  quiz: number | null;
  mock: number | null;
};

const RATING_SCORE: Record<number, number> = { 1: 0.15, 2: 0.55, 3: 0.85, 4: 1 };

/** Readiness per topic from flashcard performance, quiz scores and mock results. */
export async function computeReadiness(spaceId: string) {
  const db = await getDb();
  const now = new Date();
  const [topicRows, cards, reviews, attemptRows, mockRows] = await Promise.all([
    db.select().from(schema.topics).where(eq(schema.topics.prepSpaceId, spaceId)).orderBy(asc(schema.topics.priority), asc(schema.topics.position)),
    db
      .select({ id: schema.flashcards.id, topicId: schema.flashcards.topicId, dueAt: schema.flashcards.dueAt, fsrs: schema.flashcards.fsrsState })
      .from(schema.flashcards)
      .where(eq(schema.flashcards.prepSpaceId, spaceId)),
    db
      .select({ flashcardId: schema.cardReviews.flashcardId, rating: schema.cardReviews.rating, at: schema.cardReviews.reviewedAt })
      .from(schema.cardReviews)
      .innerJoin(schema.flashcards, eq(schema.flashcards.id, schema.cardReviews.flashcardId))
      .where(eq(schema.flashcards.prepSpaceId, spaceId))
      .orderBy(desc(schema.cardReviews.reviewedAt)),
    db
      .select({ questionId: schema.attempts.questionId, topicId: schema.questions.topicId, score: schema.attempts.score })
      .from(schema.attempts)
      .innerJoin(schema.questions, eq(schema.questions.id, schema.attempts.questionId))
      .where(eq(schema.questions.prepSpaceId, spaceId))
      .orderBy(desc(schema.attempts.createdAt)),
    db
      .select({ meta: schema.mockMessages.meta })
      .from(schema.mockMessages)
      .innerJoin(schema.mockSessions, eq(schema.mockSessions.id, schema.mockMessages.mockSessionId))
      .where(and(eq(schema.mockSessions.prepSpaceId, spaceId), eq(schema.mockMessages.role, "candidate"))),
  ]);

  const lastRating = new Map<string, number>();
  for (const r of reviews) if (!lastRating.has(r.flashcardId)) lastRating.set(r.flashcardId, r.rating);
  const lastAttempt = new Map<string, { topicId: string | null; score: number }>();
  for (const a of attemptRows) if (!lastAttempt.has(a.questionId)) lastAttempt.set(a.questionId, a);
  const mockFeedback = mockRows.map((m) => m.meta.feedback).filter((f) => !!f);

  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

  const topics: TopicReadiness[] = topicRows.map((t) => {
    const tc = cards.filter((c) => c.topicId === t.id);
    const reviewed = tc.filter((c) => lastRating.has(c.id));
    const cardSignal = reviewed.length ? reviewed.reduce((n, c) => n + RATING_SCORE[lastRating.get(c.id)!], 0) / tc.length : null;
    const quiz = mean(Array.from(lastAttempt.values()).filter((a) => a.topicId === t.id).map((a) => a.score));
    const mock = mean(mockFeedback.filter((f) => f!.topicId === t.id).map((f) => (f!.overall - 1) / 4));
    const signals = [cardSignal, quiz, mock].filter((x): x is number => x !== null);
    return {
      id: t.id,
      name: t.name,
      priority: t.priority,
      readiness: signals.length ? mean(signals) : null,
      cards: { total: tc.length, reviewed: reviewed.length, due: tc.filter((c) => c.dueAt <= now).length },
      quiz,
      mock,
    };
  });

  const active = topics.some((t) => t.readiness !== null);
  let overall: number | null = null;
  if (active) {
    let w = 0;
    let s = 0;
    for (const t of topics) {
      const weight = 6 - t.priority;
      w += weight;
      s += weight * (t.readiness ?? 0);
    }
    overall = w ? s / w : null;
  }
  return { overall, topics };
}

export async function countDueCards(spaceIds: string[]) {
  if (!spaceIds.length) return new Map<string, number>();
  const db = await getDb();
  const rows = await db
    .select({ spaceId: schema.flashcards.prepSpaceId, n: count() })
    .from(schema.flashcards)
    .where(and(inArray(schema.flashcards.prepSpaceId, spaceIds), lte(schema.flashcards.dueAt, new Date())))
    .groupBy(schema.flashcards.prepSpaceId);
  return new Map(rows.map((r) => [r.spaceId, Number(r.n)]));
}

export async function spaceStats(spaceIds: string[]) {
  const db = await getDb();
  if (!spaceIds.length) return { cards: new Map<string, number>(), topics: new Map<string, number>() };
  const [cardRows, topicRows] = await Promise.all([
    db
      .select({ spaceId: schema.flashcards.prepSpaceId, n: count() })
      .from(schema.flashcards)
      .where(inArray(schema.flashcards.prepSpaceId, spaceIds))
      .groupBy(schema.flashcards.prepSpaceId),
    db
      .select({ spaceId: schema.topics.prepSpaceId, n: count() })
      .from(schema.topics)
      .where(inArray(schema.topics.prepSpaceId, spaceIds))
      .groupBy(schema.topics.prepSpaceId),
  ]);
  return {
    cards: new Map(cardRows.map((r) => [r.spaceId, Number(r.n)])),
    topics: new Map(topicRows.map((r) => [r.spaceId, Number(r.n)])),
  };
}

/** User-wide activity for the dashboard tiles. */
export async function userActivity(userId: string) {
  const db = await getDb();
  const since = new Date(Date.now() - 7 * 864e5);
  const [[reviews], [quizzes], [mocks]] = await Promise.all([
    db
      .select({ n: count() })
      .from(schema.cardReviews)
      .where(and(eq(schema.cardReviews.userId, userId), sql`${schema.cardReviews.reviewedAt} >= ${since}`)),
    db
      .select({ n: count() })
      .from(schema.quizzes)
      .innerJoin(schema.prepSpaces, eq(schema.prepSpaces.id, schema.quizzes.prepSpaceId))
      .where(and(eq(schema.prepSpaces.userId, userId), sql`${schema.quizzes.completedAt} is not null`)),
    db
      .select({ n: count() })
      .from(schema.mockSessions)
      .innerJoin(schema.prepSpaces, eq(schema.prepSpaces.id, schema.mockSessions.prepSpaceId))
      .where(and(eq(schema.prepSpaces.userId, userId), eq(schema.mockSessions.status, "completed"))),
  ]);
  return { reviewsThisWeek: Number(reviews.n), quizzesDone: Number(quizzes.n), mocksDone: Number(mocks.n) };
}
