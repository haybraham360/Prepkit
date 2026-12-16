import { notFound } from "next/navigation";
import { asc, count, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { getOwnedSpace } from "@/lib/data/access";
import { getDb, schema } from "@/lib/db";
import { MaterialManager } from "./manager";

export default async function MaterialPage(props: PageProps<"/prep/[id]/material">) {
  const user = await requireUser();
  const { id } = await props.params;
  const { error } = await props.searchParams;
  const space = await getOwnedSpace(user.id, id);
  if (!space) notFound();
  const db = await getDb();
  const docs = await db.select().from(schema.documents).where(eq(schema.documents.prepSpaceId, id)).orderBy(asc(schema.documents.createdAt));
  const chunkCounts = await db
    .select({ documentId: schema.chunks.documentId, n: count() })
    .from(schema.chunks)
    .where(eq(schema.chunks.prepSpaceId, id))
    .groupBy(schema.chunks.documentId);
  const counts = new Map(chunkCounts.map((c) => [c.documentId, Number(c.n)]));
  return (
    <MaterialManager
      spaceId={id}
      initialError={typeof error === "string" ? error : null}
      docs={docs.map((d) => ({
        id: d.id,
        fileName: d.fileName,
        fileType: d.fileType,
        sizeBytes: d.sizeBytes,
        status: d.status,
        error: d.error,
        pageCount: d.pageCount,
        chunks: counts.get(d.id) ?? 0,
        createdAt: d.createdAt.toISOString(),
      }))}
    />
  );
}
