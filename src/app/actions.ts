"use server";

import { after } from "next/server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { cookies } from "next/headers";
import { deleteSession, requireUser, WORKSPACE_COOKIE } from "@/lib/auth/session";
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


export async function signOut() {
  const store = await cookies();
  const token = store.get(WORKSPACE_COOKIE)?.value;
  if (token) await deleteSession(token);
  store.delete(WORKSPACE_COOKIE);
  redirect("/login");
}
