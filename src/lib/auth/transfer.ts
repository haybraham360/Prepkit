import { randomInt } from "node:crypto";
import { and, count, eq, gt, lte } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { hashToken, newWorkspaceToken, WORKSPACE_MAX_AGE } from "./session";

/**
 * Workspace transfer: there are no accounts, so to open a workspace in another browser the
 * learner asks for a short one-time code here and types it in there.
 *
 * - 8 characters from a 32-letter alphabet without look-alikes (≈ 1.1 trillion codes)
 * - only a hash is stored, valid for 10 minutes, deleted on first use
 * - asking for a new code cancels the previous one
 * - failed attempts are limited per browser
 */
export const CODE_TTL_MS = 10 * 60 * 1000;
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // no 0/O, 1/I
const CODE_LENGTH = 8;

export function generateCode(): string {
  let raw = "";
  for (let i = 0; i < CODE_LENGTH; i++) raw += ALPHABET[randomInt(ALPHABET.length)];
  return formatCode(raw);
}

export const formatCode = (raw: string) => `${raw.slice(0, 4)}-${raw.slice(4)}`;

/** Accepts "abcd-efgh", "ABCD EFGH", any case, with or without the dash. */
export function normalizeCode(input: string): string | null {
  const raw = input.toUpperCase().replace(/[\s-]/g, "");
  if (raw.length !== CODE_LENGTH) return null;
  for (const ch of raw) if (!ALPHABET.includes(ch)) return null;
  return raw;
}

export async function createTransferCode(userId: string, now = new Date()) {
  const db = await getDb();
  await db.delete(schema.transferCodes).where(eq(schema.transferCodes.userId, userId));
  await db.delete(schema.transferCodes).where(lte(schema.transferCodes.expiresAt, now));
  const code = generateCode();
  const expiresAt = new Date(now.getTime() + CODE_TTL_MS);
  await db.insert(schema.transferCodes).values({ id: hashToken(normalizeCode(code)!), userId, expiresAt });
  return { code, expiresAt };
}

// ---- brute-force guard (per browser, in memory: enough for a single server process) ----

const MAX_FAILURES = 8;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map<string, number[]>();

function recentFailures(key: string, now: number) {
  const list = (failures.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  failures.set(key, list);
  return list;
}

export type RedeemResult =
  | { ok: true; token: string; userId: string; sameWorkspace: boolean }
  | { ok: false; error: string };

/**
 * Redeem a code from the browser identified by `currentToken` (its workspace cookie, if any).
 * On success, returns a brand-new cookie token for the code's workspace. The browser's old
 * workspace session is removed, and the old workspace itself is deleted if it was empty.
 */
export async function redeemTransferCode(input: string, currentToken: string | null, now = new Date()): Promise<RedeemResult> {
  const limiterKey = currentToken ? hashToken(currentToken) : "anonymous";
  if (recentFailures(limiterKey, now.getTime()).length >= MAX_FAILURES) {
    return { ok: false, error: "Too many attempts. Wait 15 minutes and get a new code." };
  }
  const fail = (error: string): RedeemResult => {
    recentFailures(limiterKey, now.getTime()).push(now.getTime());
    return { ok: false, error };
  };

  const raw = normalizeCode(input);
  if (!raw) return fail("That doesn't look like a code. It has 8 letters and numbers, like K7QM-4XPA.");

  const db = await getDb();
  // Delete-and-return makes the code single-use even if two browsers race.
  const [row] = await db
    .delete(schema.transferCodes)
    .where(and(eq(schema.transferCodes.id, hashToken(raw)), gt(schema.transferCodes.expiresAt, now)))
    .returning();
  if (!row) return fail("That code is wrong or has expired. Codes last 10 minutes and work once.");

  const currentSession = currentToken
    ? (await db.select().from(schema.sessions).where(eq(schema.sessions.id, hashToken(currentToken))).limit(1))[0]
    : undefined;
  if (currentSession?.userId === row.userId) {
    return { ok: true, token: currentToken!, userId: row.userId, sameWorkspace: true };
  }

  const token = newWorkspaceToken();
  await db.insert(schema.sessions).values({
    id: hashToken(token),
    userId: row.userId,
    expiresAt: new Date(now.getTime() + WORKSPACE_MAX_AGE * 1000),
  });

  if (currentSession) {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, currentSession.id));
    // Tidy up the workspace this browser leaves behind, but only if nothing is in it
    // and no other browser still uses it.
    const [{ n: spaces }] = await db
      .select({ n: count() })
      .from(schema.prepSpaces)
      .where(eq(schema.prepSpaces.userId, currentSession.userId));
    const [{ n: sessions }] = await db
      .select({ n: count() })
      .from(schema.sessions)
      .where(eq(schema.sessions.userId, currentSession.userId));
    if (spaces === 0 && sessions === 0) await db.delete(schema.users).where(eq(schema.users.id, currentSession.userId));
  }
  failures.delete(limiterKey);
  return { ok: true, token, userId: row.userId, sameWorkspace: false };
}

/** Number of Prep Spaces in a workspace: used to warn before switching away from it. */
export async function spaceCount(userId: string) {
  const db = await getDb();
  const [{ n }] = await db.select({ n: count() }).from(schema.prepSpaces).where(eq(schema.prepSpaces.userId, userId));
  return n;
}
