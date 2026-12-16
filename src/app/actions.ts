"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { cookies } from "next/headers";
import { requireUser, WORKSPACE_COOKIE, workspaceCookieOptions } from "@/lib/auth/session";
import { createTransferCode, redeemTransferCode } from "@/lib/auth/transfer";
import { addSampleSpaces } from "@/lib/seed";
import { runBuildKit } from "@/lib/kit/pipeline";
import { deleteUpload } from "@/lib/storage";
import { aiEnabled } from "@/lib/env";

/** Add the sample Prep Spaces to this browser's workspace. */
export async function loadSamples() {
  const user = await requireUser();
  const jobs = await addSampleSpaces(user.id);
  if (aiEnabled()) {
    // Claude takes a little while: build in the background and show progress on the dashboard.
    after(() => Promise.all(jobs.map((j) => runBuildKit(j.jobId, user.id))));
  } else {
    await Promise.all(jobs.map((j) => runBuildKit(j.jobId, user.id)));
  }
  redirect("/dashboard");
}

export async function updateName(form: FormData) {
  const user = await requireUser();
  const name = z.string().trim().max(60).catch("").parse(form.get("name"));
  const db = await getDb();
  await db.update(schema.users).set({ name }).where(eq(schema.users.id, user.id));
  revalidatePath("/", "layout");
}

/** Delete everything in this workspace. */
export async function clearWorkspace() {
  const user = await requireUser();
  const db = await getDb();
  const spaces = await db.select({ id: schema.prepSpaces.id }).from(schema.prepSpaces).where(eq(schema.prepSpaces.userId, user.id));
  for (const s of spaces) {
    const docs = await db.select({ p: schema.documents.storagePath }).from(schema.documents).where(eq(schema.documents.prepSpaceId, s.id));
    await Promise.all(docs.map((d) => deleteUpload(d.p)));
  }
  await db.delete(schema.prepSpaces).where(eq(schema.prepSpaces.userId, user.id));
  await db.delete(schema.aiUsage).where(eq(schema.aiUsage.userId, user.id));
  redirect("/dashboard");
}

// ---- workspace transfer (see src/lib/auth/transfer.ts) ----

/** A one-time code that opens this workspace in another browser. */
export async function createTransferCodeAction(): Promise<{ code: string; expiresAt: string }> {
  const user = await requireUser();
  const { code, expiresAt } = await createTransferCode(user.id);
  return { code, expiresAt: expiresAt.toISOString() };
}

export type RedeemState = { error: string | null };

/** Switch this browser to the workspace a code belongs to. */
export async function redeemTransferCodeAction(_prev: RedeemState, form: FormData): Promise<RedeemState> {
  const store = await cookies();
  const result = await redeemTransferCode(String(form.get("code") ?? ""), store.get(WORKSPACE_COOKIE)?.value ?? null);
  if (!result.ok) return { error: result.error };
  store.set(WORKSPACE_COOKIE, result.token, workspaceCookieOptions);
  revalidatePath("/", "layout");
  redirect("/dashboard");
}
