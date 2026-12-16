import fs from "node:fs/promises";
import path from "node:path";
import { env } from "@/lib/env";

/** Local-disk file storage (swap for Supabase Storage / S3 in production — see docs/decisions.md). */
const root = () => path.resolve(process.cwd(), env.DATA_DIR, "uploads");

const safe = (s: string) => s.replace(/[^a-zA-Z0-9._-]/g, "_");

export async function saveUpload(spaceId: string, docId: string, fileName: string, bytes: Uint8Array) {
  const rel = path.join(safe(spaceId), `${safe(docId)}-${safe(fileName)}`);
  const full = path.join(root(), rel);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, bytes);
  return rel;
}

export async function readUpload(rel: string): Promise<Uint8Array> {
  const full = path.join(root(), rel);
  if (!full.startsWith(root())) throw new Error("Invalid path");
  return new Uint8Array(await fs.readFile(full));
}

export async function deleteUpload(rel: string | null) {
  if (!rel) return;
  const full = path.join(root(), rel);
  if (!full.startsWith(root())) return;
  await fs.rm(full, { force: true });
}
