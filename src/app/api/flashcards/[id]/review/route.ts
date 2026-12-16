import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handler, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/session";
import { requireOwnedFlashcard } from "@/lib/data/access";
import { review, type ReviewRating } from "@/lib/fsrs";

const Body = z.object({ rating: z.number().int().min(1).max(4) });

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/flashcards/[id]/review">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const card = await requireOwnedFlashcard(user.id, id);
  const { rating } = await readJson(req, Body);
  const { state, dueAt } = review(card.fsrsState, rating as ReviewRating);
  const db = await getDb();
  await db.update(schema.flashcards).set({ fsrsState: state, dueAt }).where(eq(schema.flashcards.id, id));
  await db.insert(schema.cardReviews).values({ flashcardId: id, userId: user.id, rating, nextDueAt: dueAt });
  return Response.json({ dueAt });
});
