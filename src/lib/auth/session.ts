import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { and, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

/**
 * Sessions. Every browser gets its own private space without signing in: on the first visit the
 * proxy gives it a random token in an httpOnly cookie, and the first page that needs a user
 * creates a guest account for that token. The database stores only the token's SHA-256 hash.
 * Signing in with Google (optional) moves the guest's data into a Google account, so it can be
 * opened on other devices too.
 */
export const WORKSPACE_COOKIE = "prepkit_workspace";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const WORKSPACE_MAX_AGE = 60 * 60 * 24 * 400;

export const workspaceCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: WORKSPACE_MAX_AGE,
};

export function newWorkspaceToken() {
  return randomBytes(32).toString("base64url");
}

/** Create a session for a user; returns the cookie token. */
export async function createSession(userId: string) {
  const db = await getDb();
  const token = newWorkspaceToken();
  await db.insert(schema.sessions).values({
    id: hashToken(token),
    userId,
    expiresAt: new Date(Date.now() + WORKSPACE_MAX_AGE * 1000),
  });
  return token;
}

export async function deleteSession(token: string) {
  const db = await getDb();
  await db.delete(schema.sessions).where(eq(schema.sessions.id, hashToken(token)));
}

/** The account (guest or Google) for a cookie token, or null when there is no live session. */
export async function userForToken(token: string) {
  const db = await getDb();
  const [found] = await db
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, image: schema.users.image })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, hashToken(token)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  return found ?? null;
}

/** Tokens the proxy hands out: 32 random bytes, base64url. Anything else is ignored. */
export const isWorkspaceToken = (token: string) => /^[A-Za-z0-9_-]{43}$/.test(token);

/** Give a new browser token its own guest account. Safe to call twice for the same token. */
export async function createGuestForToken(token: string) {
  const existing = await userForToken(token);
  if (existing) return existing;
  const db = await getDb();
  const id = hashToken(token);
  // A stale (expired) session for this token would block the insert; clear it first.
  await db.delete(schema.sessions).where(eq(schema.sessions.id, id));
  const [guest] = await db.insert(schema.users).values({}).returning({ id: schema.users.id });
  const inserted = await db
    .insert(schema.sessions)
    .values({ id, userId: guest.id, expiresAt: new Date(Date.now() + WORKSPACE_MAX_AGE * 1000) })
    .onConflictDoNothing()
    .returning({ id: schema.sessions.id });
  // Another request created it at the same moment: keep theirs, drop ours.
  if (inserted.length === 0) await db.delete(schema.users).where(eq(schema.users.id, guest.id));
  return userForToken(token);
}

/** The current browser's account, if it has one yet. Cached per request. */
export const getCurrentUser = cache(async () => {
  const store = await cookies();
  const token = store.get(WORKSPACE_COOKIE)?.value;
  if (!token) return null;
  return userForToken(token);
});

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** The current browser's account, creating its private guest space on first use. */
const getOrCreateUser = cache(async () => {
  const user = await getCurrentUser();
  if (user) return user;
  const token = (await cookies()).get(WORKSPACE_COOKIE)?.value;
  if (!token || !isWorkspaceToken(token)) return null;
  return createGuestForToken(token);
});

/** For pages and server actions. The proxy always sets the cookie on pages, so this has a user. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getOrCreateUser();
  if (!user) redirect("/");
  return user;
}

/** For route handlers. */
export async function requireApiUser(): Promise<SessionUser> {
  const user = await getOrCreateUser();
  if (!user) throw new HttpError(401, "Open PrepKit in your browser first.");
  return user;
}
