import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { handler } from "@/lib/api";
import { HttpError, requireApiUser } from "@/lib/auth/session";
import { isUuid, requireOwnedSpace } from "@/lib/data/access";
import { deleteUpload } from "@/lib/storage";

export const DELETE = handler(async (_req: Request, ctx: RouteContext<"/api/prep/[id]/documents/[docId]">) => {
  const user = await requireApiUser();
  const { id, docId } = await ctx.params;
  await requireOwnedSpace(user.id, id);
  if (!isUuid(docId)) throw new HttpError(404, "Document not found");
  const db = await getDb();
  const [doc] = await db
    .delete(schema.documents)
    .where(and(eq(schema.documents.id, docId), eq(schema.documents.prepSpaceId, id)))
    .returning();
  if (!doc) throw new HttpError(404, "Document not found");
  await deleteUpload(doc.storagePath);
  return Response.json({ ok: true });
});
