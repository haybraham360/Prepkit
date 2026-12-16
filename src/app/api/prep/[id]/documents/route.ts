import { randomUUID } from "node:crypto";
import { getDb, schema } from "@/lib/db";
import { handler } from "@/lib/api";
import { HttpError, requireApiUser } from "@/lib/auth/session";
import { requireOwnedSpace } from "@/lib/data/access";
import { detectKind, sniffMatches } from "@/lib/ingest/parse";
import { saveUpload } from "@/lib/storage";
import { env } from "@/lib/env";

/**
 * Upload material: multipart form with any number of `files`, and/or `text` (+ optional `textTitle`).
 * Files are validated (type, magic bytes, size) and stored; parsing happens in the generation job.
 */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/prep/[id]/documents">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await requireOwnedSpace(user.id, id);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "Expected a multipart form upload");
  }
  const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
  const text = String(form.get("text") ?? "").trim();
  const textTitle = String(form.get("textTitle") ?? "").trim() || "Pasted notes";
  if (!files.length && !text) throw new HttpError(400, "Add a file or paste some text.");
  if (files.length > 10) throw new HttpError(400, "Upload at most 10 files at a time.");

  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  const prepared: { fileName: string; kind: string; bytes: Uint8Array }[] = [];
  for (const f of files) {
    const kind = detectKind(f.name, f.type);
    if (!kind) throw new HttpError(415, `“${f.name}” isn't supported. Use PDF, DOCX, TXT or Markdown.`);
    if (f.size === 0) throw new HttpError(400, `“${f.name}” is empty.`);
    if (f.size > maxBytes) throw new HttpError(413, `“${f.name}” is larger than ${env.MAX_UPLOAD_MB} MB.`);
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (!sniffMatches(kind, bytes)) throw new HttpError(415, `“${f.name}” doesn't look like a valid ${kind.toUpperCase()} file.`);
    prepared.push({ fileName: f.name.slice(0, 200), kind, bytes });
  }
  if (text) {
    if (text.length < 40) throw new HttpError(400, "Pasted text is too short to study from.");
    const bytes = new TextEncoder().encode(text);
    if (bytes.length > maxBytes) throw new HttpError(413, "Pasted text is too long.");
    prepared.push({ fileName: textTitle.slice(0, 120), kind: "paste", bytes });
  }

  const db = await getDb();
  const created = [];
  for (const p of prepared) {
    const docId = randomUUID();
    const storagePath = await saveUpload(id, docId, p.kind === "paste" ? "pasted.txt" : p.fileName, p.bytes);
    const [doc] = await db
      .insert(schema.documents)
      .values({ id: docId, prepSpaceId: id, fileName: p.fileName, fileType: p.kind, storagePath, sizeBytes: p.bytes.length })
      .returning();
    created.push(doc);
  }
  return Response.json({ documents: created }, { status: 201 });
});
