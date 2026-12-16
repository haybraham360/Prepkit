import fs from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

/**
 * Uploaded files. On Vercel (a Blob store is connected) they go to private Vercel Blob storage;
 * everywhere else they are kept on local disk under DATA_DIR/uploads.
 * Either way the database stores the same relative key, e.g. "<spaceId>/<docId>-<file>".
 */
const useBlob = () => Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
const blobPath = (rel: string) => `uploads/${rel.split(path.sep).join("/")}`;

const root = () => path.resolve(process.cwd(), env.DATA_DIR, "uploads");

const safe = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, "_");

export async function saveUpload(spaceId: string, docId: string, fileName: string, bytes: Uint8Array) {
  const rel = `${safe(spaceId)}/${safe(docId)}-${safe(fileName)}`;
  if (useBlob()) {
    const { put } = await import("@vercel/blob");
    await put(blobPath(rel), Buffer.from(bytes), { access: "private", allowOverwrite: true });
    return rel;
  }
  const full = path.join(root(), rel);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, bytes);
  return rel;
}

export async function readUpload(rel: string): Promise<Uint8Array> {
  if (useBlob()) {
    const { get } = await import("@vercel/blob");
    const res = await get(blobPath(rel), { access: "private", useCache: false });
    if (!res || res.statusCode !== 200) throw new Error("Uploaded file not found");
    return new Uint8Array(await new Response(res.stream).arrayBuffer());
  }
  const full = path.join(root(), rel);
  if (!full.startsWith(root())) throw new Error("Invalid path");
  return new Uint8Array(await fs.readFile(full));
}

export async function deleteUpload(rel: string | null) {
  if (!rel) return;
  if (useBlob()) {
    const { del } = await import("@vercel/blob");
    await del(blobPath(rel)).catch(() => {});
    return;
  }
  const full = path.join(root(), rel);
  if (!full.startsWith(root())) return;
  await fs.rm(full, { force: true });
}
