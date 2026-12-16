import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handler, readJson } from "@/lib/api";
import { HttpError, requireApiUser } from "@/lib/auth/session";
import { requireOwnedSpace } from "@/lib/data/access";
import { CardInputSchema } from "@/lib/validation";

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/prep/[id]/flashcards">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await requireOwnedSpace(user.id, id);
  const body = await readJson(req, CardInputSchema);
  const db = await getDb();
  if (body.topicId) {
    const [t] = await db
      .select({ id: schema.topics.id })
      .from(schema.topics)
      .where(and(eq(schema.topics.id, body.topicId), eq(schema.topics.prepSpaceId, id)));
    if (!t) throw new HttpError(400, "Unknown topic");
  }
  const [card] = await db
    .insert(schema.flashcards)
    .values({ prepSpaceId: id, topicId: body.topicId ?? null, type: body.type, front: body.front, back: body.back, isUserCreated: true })
    .returning();
  return Response.json({ card }, { status: 201 });
});
