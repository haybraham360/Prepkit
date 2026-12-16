import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "prepkit-transfer-"));
process.env.DATA_DIR = dataDir;
process.env.AI_MODE = "offline";

const { eq } = await import("drizzle-orm");
const { getDb, schema } = await import("@/lib/db");
const { hashToken, newWorkspaceToken } = await import("./session");
const { CODE_TTL_MS, createTransferCode, generateCode, normalizeCode, redeemTransferCode } = await import("./transfer");

afterAll(() => fs.rmSync(dataDir, { recursive: true, force: true }));

/** A browser: a workspace user plus the cookie token that maps to it. */
async function browser(withSpace = false) {
  const db = await getDb();
  const [user] = await db.insert(schema.users).values({}).returning();
  const token = newWorkspaceToken();
  await db.insert(schema.sessions).values({ id: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + 864e5) });
  if (withSpace) await db.insert(schema.prepSpaces).values({ userId: user.id, title: "Mine", goalType: "general" });
  return { userId: user.id, token };
}

async function userOfToken(token: string) {
  const db = await getDb();
  const [s] = await db.select().from(schema.sessions).where(eq(schema.sessions.id, hashToken(token)));
  return s?.userId ?? null;
}

describe("codes", () => {
  it("look like XXXX-XXXX without ambiguous characters", () => {
    for (let i = 0; i < 200; i++) expect(generateCode()).toMatch(/^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/);
  });

  it("normalise case, spaces and dashes, and reject anything else", () => {
    expect(normalizeCode(" k7qm 4xpa ")).toBe("K7QM4XPA");
    expect(normalizeCode("K7QM-4XPA")).toBe("K7QM4XPA");
    expect(normalizeCode("LLLL-LLLL")).toBe("LLLLLLLL");
    expect(normalizeCode("K7QM-4XP")).toBeNull();
    expect(normalizeCode("K7QM-4XP0")).toBeNull(); // 0 is not in the alphabet
    expect(normalizeCode("")).toBeNull();
  });
});

describe("redeemTransferCode", () => {
  it("opens the same workspace in a new browser, once", async () => {
    const laptop = await browser(true);
    const phone = await browser();
    const { code } = await createTransferCode(laptop.userId);

    const r = await redeemTransferCode(code.toLowerCase(), phone.token);
    expect(r).toMatchObject({ ok: true, userId: laptop.userId, sameWorkspace: false });
    if (!r.ok) return;
    expect(await userOfToken(r.token)).toBe(laptop.userId);
    expect(await userOfToken(laptop.token)).toBe(laptop.userId); // the original browser keeps working

    // the phone's old, empty workspace is gone
    expect(await userOfToken(phone.token)).toBeNull();
    const db = await getDb();
    expect(await db.select().from(schema.users).where(eq(schema.users.id, phone.userId))).toEqual([]);

    // single use
    const again = await redeemTransferCode(code, (await browser()).token);
    expect(again.ok).toBe(false);
  });

  it("keeps a non-empty workspace it switches away from", async () => {
    const a = await browser(true);
    const b = await browser(true);
    const { code } = await createTransferCode(a.userId);
    expect((await redeemTransferCode(code, b.token)).ok).toBe(true);
    const db = await getDb();
    expect(await db.select().from(schema.prepSpaces).where(eq(schema.prepSpaces.userId, b.userId))).toHaveLength(1);
  });

  it("works for a browser with no workspace cookie", async () => {
    const a = await browser();
    const { code } = await createTransferCode(a.userId);
    const r = await redeemTransferCode(code, null);
    expect(r.ok && (await userOfToken(r.token))).toBe(a.userId);
  });

  it("is a no-op in the same browser", async () => {
    const a = await browser();
    const { code } = await createTransferCode(a.userId);
    expect(await redeemTransferCode(code, a.token)).toEqual({ ok: true, token: a.token, userId: a.userId, sameWorkspace: true });
  });

  it("rejects expired codes", async () => {
    const a = await browser();
    const now = new Date();
    const { code } = await createTransferCode(a.userId, now);
    const later = new Date(now.getTime() + CODE_TTL_MS + 1000);
    const r = await redeemTransferCode(code, (await browser()).token, later);
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/expired/) });
  });

  it("cancels the previous code when a new one is made", async () => {
    const a = await browser();
    const first = await createTransferCode(a.userId);
    const second = await createTransferCode(a.userId);
    expect((await redeemTransferCode(first.code, (await browser()).token)).ok).toBe(false);
    expect((await redeemTransferCode(second.code, (await browser()).token)).ok).toBe(true);
  });

  it("locks a browser out after repeated wrong codes", async () => {
    const owner = await browser();
    const attacker = await browser();
    const { code } = await createTransferCode(owner.userId);
    for (let i = 0; i < 8; i++) {
      const r = await redeemTransferCode(generateCode(), attacker.token);
      expect(r.ok).toBe(false);
    }
    const blocked = await redeemTransferCode(code, attacker.token);
    expect(blocked).toMatchObject({ ok: false, error: expect.stringMatching(/Too many attempts/) });
    // the real owner's code still works from another browser
    expect((await redeemTransferCode(code, (await browser()).token)).ok).toBe(true);
  });
});
