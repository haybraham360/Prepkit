import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "prepkit-accounts-"));
process.env.DATA_DIR = dataDir;
process.env.AI_MODE = "offline";

const { eq } = await import("drizzle-orm");
const { getDb, schema } = await import("@/lib/db");
const { createSession, userForToken } = await import("./session");
const { devIdentity, signIn } = await import("./accounts");

afterAll(() => fs.rmSync(dataDir, { recursive: true, force: true }));

const google = (n: string) => ({ googleId: `g-${n}`, email: `${n}@example.com`, name: n, image: null });

async function spacesOf(userId: string) {
  const db = await getDb();
  return (await db.select().from(schema.prepSpaces).where(eq(schema.prepSpaces.userId, userId))).map((s) => s.title);
}

describe("signIn", () => {
  it("creates an account once and reuses it on later sign-ins", async () => {
    const first = await signIn(google("amaka"), null);
    const second = await signIn(google("amaka"), null);
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.userId).toBe(first.userId);
    expect(await userForToken(first.token)).toMatchObject({ id: first.userId, email: "amaka@example.com", name: "amaka" });
    expect(await userForToken(second.token)).toMatchObject({ id: first.userId }); // both devices stay signed in
  });

  it("keeps each account's Prep Spaces separate", async () => {
    const db = await getDb();
    const a = await signIn(google("tobi"), null);
    const b = await signIn(google("zainab"), null);
    await db.insert(schema.prepSpaces).values({ userId: a.userId, title: "Tobi's exam", goalType: "exam" });
    await db.insert(schema.prepSpaces).values({ userId: b.userId, title: "Zainab's interview", goalType: "interview" });
    expect(await spacesOf(a.userId)).toEqual(["Tobi's exam"]);
    expect(await spacesOf(b.userId)).toEqual(["Zainab's interview"]);
  });

  it("moves a guest workspace's Prep Spaces into the account, then removes the guest", async () => {
    const db = await getDb();
    const [guest] = await db.insert(schema.users).values({}).returning();
    await db.insert(schema.prepSpaces).values({ userId: guest.id, title: "Made before accounts", goalType: "general" });
    const guestToken = await createSession(guest.id);
    expect(await userForToken(guestToken)).toBeNull(); // guests can't use the app any more

    const r = await signIn(google("chidi"), guestToken);
    expect(await spacesOf(r.userId)).toEqual(["Made before accounts"]);
    expect(await db.select().from(schema.users).where(eq(schema.users.id, guest.id))).toEqual([]);
  });

  it("switching accounts in one browser ends the previous account's session there", async () => {
    const a = await signIn(google("bola"), null);
    const b = await signIn(google("emeka"), a.token);
    expect(await userForToken(a.token)).toBeNull();
    expect(await userForToken(b.token)).toMatchObject({ email: "emeka@example.com" });
    // bola's account and data are untouched
    expect((await signIn(google("bola"), null)).userId).toBe(a.userId);
  });

  it("links the test sign-in and Google sign-in for the same email", async () => {
    const dev = await signIn(devIdentity("Funke@Example.com"), null);
    const real = await signIn(google("funke"), null);
    expect(real.userId).toBe(dev.userId);
    expect(real.created).toBe(false);
  });

  it("rejects expired sessions", async () => {
    const db = await getDb();
    const a = await signIn(google("ngozi"), null);
    await db.update(schema.sessions).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await userForToken(a.token)).toBeNull();
  });
});
