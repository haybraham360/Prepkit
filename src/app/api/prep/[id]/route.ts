import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handler, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/session";
import { requireOwnedSpace } from "@/lib/data/access";
import { deleteUpload } from "@/lib/storage";
import { UpdatePrepSchema } from "@/lib/validation";

export const PATCH = handler(async (req: Request, ctx: RouteContext<"/api/prep/[id]">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const space = await requireOwnedSpace(user.id, id);
  const body = await readJson(req, UpdatePrepSchema);
  const db = await getDb();
  await db
    .update(schema.prepSpaces)
    .set({
      ...(body.title ? { title: body.title } : {}),
      ...(body.goalType ? { goalType: body.goalType } : {}),
      ...(body.context ? { context: { ...space.context, ...body.context } } : {}),
    })
    .where(eq(schema.prepSpaces.id, id));
  return Response.json({ ok: true });
});

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/prep/[id]">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await requireOwnedSpace(user.id, id);
  const db = await getDb();
  const docs = await db.select().from(schema.documents).where(eq(schema.documents.prepSpaceId, id));
  await db.delete(schema.prepSpaces).where(eq(schema.prepSpaces.id, id));
  await Promise.all(docs.map((d) => deleteUpload(d.storagePath)));
  return Response.json({ ok: true });
});
