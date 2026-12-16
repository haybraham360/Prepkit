/**
 * Runs the mock-interview flow against a real (embedded) Postgres in a temp directory,
 * using the offline engine, so no network or API key is needed.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "prepkit-test-"));
process.env.DATA_DIR = dataDir;
process.env.AI_MODE = "offline";

// Imported after the env is set: env.ts reads it once at module load.
const { getDb, schema } = await import("@/lib/db");
const { runTurn, finishSession } = await import("./session");
const { getOwnedMockSession } = await import("@/lib/data/access");
type StreamEvent = import("./session").StreamEvent;

async function drain(stream: ReadableStream<Uint8Array>): Promise<StreamEvent[]> {
  const text = await new Response(stream).text();
  return text
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as StreamEvent);
}

async function setup(subtype: "behavioral" | "technical" = "behavioral") {
  const db = await getDb();
  const [user] = await db.insert(schema.users).values({}).returning();
  const [space] = await db
    .insert(schema.prepSpaces)
    .values({ userId: user.id, title: "Backend interview", goalType: "interview", context: { role: "Backend engineer" }, status: "ready" })
    .returning();
  const [session] = await db
    .insert(schema.mockSessions)
    .values({ prepSpaceId: space.id, mode: "interview", config: { subtype, questionCount: 2, feedbackMode: "each" } })
    .returning();
  return { db, user, space, session };
}

async function reload(id: string) {
  const db = await getDb();
  const [s] = await db.select().from(schema.mockSessions).where((await import("drizzle-orm")).eq(schema.mockSessions.id, id));
  return s;
}

beforeAll(async () => {
  await getDb(); // run migrations once
});

afterAll(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("mock session", () => {
  it("opens with an interviewer question", async () => {
    const { user, space, session } = await setup();
    const events = await drain(runTurn({ userId: user.id, session, space, answer: null }));
    const done = events.at(-1);
    expect(done).toMatchObject({ type: "done", questionIndex: 1, finished: false });
    expect(events.filter((e) => e.type === "delta").length).toBeGreaterThan(0);
  });

  it("counts an answer even if the session ends during its follow-up", async () => {
    const { user, space, session } = await setup();
    await drain(runTurn({ userId: user.id, session, space, answer: null }));
    const events = await drain(runTurn({ userId: user.id, session: await reload(session.id), space, answer: "I fixed a bug." }));

    // the vague answer earns a follow-up, so no feedback is shown yet…
    expect(events.at(-1)).toMatchObject({ type: "done", isFollowUp: true, questionIndex: 1 });
    expect(events.some((e) => e.type === "feedback")).toBe(false);

    // …but ending now must still grade it
    const ended = await finishSession(user.id, await reload(session.id), space);
    expect(ended.status).toBe("completed");
    expect(ended.overallScore).toBeGreaterThan(0);
    expect(ended.report?.summary).not.toMatch(/before answering any questions/);
  });

  it("grades each question once, using the answer to the follow-up", async () => {
    const { db, user, space, session } = await setup();
    await drain(runTurn({ userId: user.id, session, space, answer: null }));
    await drain(runTurn({ userId: user.id, session: await reload(session.id), space, answer: "I fixed a bug." }));
    const events = await drain(
      runTurn({
        userId: user.id,
        session: await reload(session.id),
        space,
        answer:
          "The situation was a failing payment service during launch week. My task was to find the cause. First I added tracing, then I found a cache bug and shipped a fix with tests. As a result errors fell by 90% and we launched on time.",
      }),
    );
    expect(events.some((e) => e.type === "feedback")).toBe(true);
    expect(events.at(-1)).toMatchObject({ type: "done", questionIndex: 2, isFollowUp: false });

    const ended = await finishSession(user.id, await reload(session.id), space);
    // two graded answers to question 1, but the report counts the question once
    const graded = (await db.select().from(schema.mockMessages)).filter(
      (m) => m.mockSessionId === session.id && m.role === "candidate" && m.meta.feedback,
    );
    expect(graded).toHaveLength(2);
    const lastGrade = graded.at(-1)!.meta.feedback!.overall;
    expect(ended.overallScore).toBe(Math.round(lastGrade * 10) / 10);
  });

  it("does not show one workspace's session to another", async () => {
    const { session, user } = await setup();
    const { user: other } = await setup();
    expect(await getOwnedMockSession(user.id, session.id)).not.toBeNull();
    expect(await getOwnedMockSession(other.id, session.id)).toBeNull();
    expect(await getOwnedMockSession(user.id, "not-a-uuid")).toBeNull();
  });
});
