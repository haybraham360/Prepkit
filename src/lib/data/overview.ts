import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { computeReadiness, spaceStats, countDueCards } from "./queries";
import type { SpacePlanInput } from "@/lib/plan";

/** Everything the dashboard / schedule need about a user's spaces. */
export async function loadUserSpaces(userId: string) {
  const db = await getDb();
  const spaces = await db.select().from(schema.prepSpaces).where(eq(schema.prepSpaces.userId, userId)).orderBy(desc(schema.prepSpaces.createdAt));
  const ids = spaces.map((s) => s.id);
  const [stats, due, readiness, cards, jobs] = await Promise.all([
    spaceStats(ids),
    countDueCards(ids),
    Promise.all(spaces.map((s) => computeReadiness(s.id))),
    ids.length
      ? db.select({ spaceId: schema.flashcards.prepSpaceId, dueAt: schema.flashcards.dueAt }).from(schema.flashcards).where(inArray(schema.flashcards.prepSpaceId, ids))
      : Promise.resolve([]),
    ids.length
      ? db.select().from(schema.generationJobs).where(inArray(schema.generationJobs.prepSpaceId, ids)).orderBy(desc(schema.generationJobs.createdAt))
      : Promise.resolve([]),
  ]);
  const rows = spaces.map((space, i) => ({
    space,
    topicCount: stats.topics.get(space.id) ?? 0,
    cardCount: stats.cards.get(space.id) ?? 0,
    due: due.get(space.id) ?? 0,
    readiness: readiness[i],
    job: jobs.find((j) => j.prepSpaceId === space.id) ?? null,
  }));
  const planInputs: SpacePlanInput[] = rows.map((r) => ({
    space: r.space,
    topics: r.readiness.topics,
    cardDue: cards.filter((c) => c.spaceId === r.space.id).map((c) => c.dueAt.getTime()),
  }));
  return { rows, planInputs };
}
