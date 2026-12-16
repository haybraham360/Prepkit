import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handler, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/session";
import { requireOwnedFlashcard } from "@/lib/data/access";
import { CardInputSchema } from "@/lib/validation";

export const PATCH = handler(async (req: Request, ctx: RouteContext<"/api/flashcards/[id]">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await requireOwnedFlashcard(user.id, id);
  const body = await readJson(req, CardInputSchema.pick({ front: true, back: true }));
  const db = await getDb();
  const [card] = await db.update(schema.flashcards).set(body).where(eq(schema.flashcards.id, id)).returning();
  return Response.json({ card });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/flashcards/[id]">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await requireOwnedFlashcard(user.id, id);
  const db = await getDb();
  await db.delete(schema.flashcards).where(eq(schema.flashcards.id, id));
  return Response.json({ ok: true });
});
