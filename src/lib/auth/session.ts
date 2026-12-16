import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { and, eq, gt, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

/**
 * Sessions. Signing in with Google creates a random token; the browser keeps it in an
 * httpOnly cookie and the database stores only its SHA-256 hash. A session counts only when
 * it belongs to a signed-in account (a user with an email). Older guest sessions from before
 * accounts existed are recognised just long enough to move their data into the account.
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

/** The signed-in account for a cookie token, or null (no session, expired, or a guest). */
export async function userForToken(token: string) {
  const db = await getDb();
  const [found] = await db
    .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, image: schema.users.image })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, hashToken(token)), gt(schema.sessions.expiresAt, new Date()), isNotNull(schema.users.email)))
    .limit(1);
  return found ? { ...found, email: found.email! } : null;
}

/** The current browser's signed-in account. Cached per request. */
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

/** For pages and server actions: sends signed-out visitors to the sign-in page. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For route handlers. */
export async function requireApiUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Sign in to continue.");
  return user;
}
