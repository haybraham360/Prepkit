import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import type { GoogleIdentity } from "./google";
import { createSession, hashToken } from "./session";

/**
 * Sign a browser in as the account for this Google identity, creating the account on first
 * sign-in. If the browser was using a guest workspace from before accounts existed, its Prep
 * Spaces move into the account. Returns the new session's cookie token.
 */
export async function signIn(identity: GoogleIdentity, currentToken: string | null): Promise<{ token: string; userId: string; created: boolean }> {
  const db = await getDb();

  let [user] = await db.select().from(schema.users).where(eq(schema.users.googleId, identity.googleId)).limit(1);
  let created = false;
  if (!user) {
    // Same email signed in a different way before (e.g. the test sign-in): link it.
    [user] = await db.select().from(schema.users).where(eq(schema.users.email, identity.email)).limit(1);
  }
  if (user) {
    [user] = await db
      .update(schema.users)
      .set({ googleId: identity.googleId, email: identity.email, image: identity.image ?? user.image, name: user.name || identity.name })
      .where(eq(schema.users.id, user.id))
      .returning();
  } else {
    [user] = await db
      .insert(schema.users)
      .values({ googleId: identity.googleId, email: identity.email, name: identity.name, image: identity.image })
      .returning();
    created = true;
  }

  if (currentToken) {
    const [current] = await db
      .select({ sessionId: schema.sessions.id, userId: schema.users.id, email: schema.users.email })
      .from(schema.sessions)
      .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
      .where(eq(schema.sessions.id, hashToken(currentToken)))
      .limit(1);
    if (current && current.userId !== user.id) {
      if (current.email === null) {
        // A guest workspace: bring its Prep Spaces along, then remove it.
        await db.update(schema.prepSpaces).set({ userId: user.id }).where(eq(schema.prepSpaces.userId, current.userId));
        await db.update(schema.aiUsage).set({ userId: user.id }).where(eq(schema.aiUsage.userId, current.userId));
        await db.delete(schema.users).where(eq(schema.users.id, current.userId));
      } else {
        // Switching accounts in this browser: end the other account's session here.
        await db.delete(schema.sessions).where(eq(schema.sessions.id, current.sessionId));
      }
    }
  }

  return { token: await createSession(user.id), userId: user.id, created };
}

/** The identity used by the email-only sign-in (development and automated tests). */
export function devIdentity(email: string): GoogleIdentity {
  const clean = email.trim().toLowerCase();
  return { googleId: `dev:${clean}`, email: clean, name: clean.split("@")[0], image: null };
}
