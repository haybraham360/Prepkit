import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

/**
 * Anonymous workspaces — there are no sign-ups. The proxy gives each browser a random
 * workspace cookie; the first time we see a token we create a guest user for it.
 * Only a hash of the token is stored.
 */
export const WORKSPACE_COOKIE = "prepkit_workspace";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const WORKSPACE_MAX_AGE = 60 * 60 * 24 * 400;

/** Cookie settings shared by the proxy (first visit) and workspace transfer. */
export const workspaceCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: WORKSPACE_MAX_AGE,
};

/** A fresh random workspace token (the cookie value). */
export function newWorkspaceToken() {
  return randomBytes(32).toString("base64url");
}

async function userForToken(token: string) {
  const db = await getDb();
  const id = hashToken(token);
  const find = () =>
    db
      .select({ id: schema.users.id, name: schema.users.name })
      .from(schema.sessions)
      .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
      .where(eq(schema.sessions.id, id))
      .limit(1);
  const [found] = await find();
  if (found) return found;

  // First visit with this token: create the guest workspace (race-safe on the session id).
  const [user] = await db
    .insert(schema.users)
    .values({})
    .returning();
  if (user) {
    const [s] = await db
      .insert(schema.sessions)
      .values({ id, userId: user.id, expiresAt: new Date(Date.now() + WORKSPACE_MAX_AGE * 1000) })
      .onConflictDoNothing()
      .returning();
    if (!s) await db.delete(schema.users).where(eq(schema.users.id, user.id));
  }
  const [created] = await find();
  return created ?? null;
}

/** The current browser's workspace user. Cached per request. */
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

/** For pages. The proxy guarantees the cookie, so this only fails if cookies are blocked. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new Error("PrepKit needs cookies enabled to keep your workspace in this browser.");
  return user;
}

/** For route handlers. */
export async function requireApiUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new HttpError(401, "Cookies are required to keep your workspace. Enable them and reload.");
  return user;
}
