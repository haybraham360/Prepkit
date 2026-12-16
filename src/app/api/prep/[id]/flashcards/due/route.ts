import { and, asc, eq, inArray, lte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handler } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/session";
import { requireOwnedSpace } from "@/lib/data/access";
import { previewIntervals } from "@/lib/fsrs";
import { getSourceMap } from "@/lib/data/queries";

/** Cards due now (optionally limited to topics via ?topics=a,b), with interval previews per rating. */
export const GET = handler(async (req: Request, ctx: RouteContext<"/api/prep/[id]/flashcards/due">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await requireOwnedSpace(user.id, id);
  const url = new URL(req.url);
  const topicIds = (url.searchParams.get("topics") ?? "").split(",").filter(Boolean);
  const all = url.searchParams.get("all") === "1"; // cram mode: everything, not just due
  const db = await getDb();
  const conds = [eq(schema.flashcards.prepSpaceId, id)];
  if (!all) conds.push(lte(schema.flashcards.dueAt, new Date()));
  if (topicIds.length) conds.push(inArray(schema.flashcards.topicId, topicIds));
  const cards = await db
    .select({ card: schema.flashcards, topicName: schema.topics.name })
    .from(schema.flashcards)
    .leftJoin(schema.topics, eq(schema.topics.id, schema.flashcards.topicId))
    .where(and(...conds))
    .orderBy(asc(schema.flashcards.dueAt))
    .limit(100);
  const sources = await getSourceMap(id);
  return Response.json({
    cards: cards.map(({ card, topicName }) => ({
      id: card.id,
      type: card.type,
      front: card.front,
      back: card.back,
      difficulty: card.difficulty,
      topicName,
      isNew: !card.fsrsState,
      intervals: previewIntervals(card.fsrsState),
      sources: card.sourceChunkIds.map((s) => sources.get(s)).filter(Boolean),
      isGeneral: card.sourceChunkIds.length === 0 ? !card.isUserCreated : card.sourceChunkIds.every((s) => sources.get(s)?.isGeneral),
    })),
  });
});
