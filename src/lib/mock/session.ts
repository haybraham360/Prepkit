import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getGenerator } from "@/lib/ai";
import type { InterviewerInput, SpaceInfo, TopicMaterial, TranscriptTurn } from "@/lib/ai/types";
import type { MockFeedback, MockMessage, MockSession, PrepSpace } from "@/lib/db/schema";
import { loadTopicMaterials } from "@/lib/data/queries";

export type StreamEvent =
  | { type: "candidate"; id: string }
  | { type: "feedback"; messageId: string; feedback: MockFeedback }
  | { type: "delta"; text: string }
  | { type: "done"; messageId: string; questionIndex: number; isFollowUp: boolean; finished: boolean }
  | { type: "error"; message: string };

const spaceInfo = (s: PrepSpace): SpaceInfo => ({ title: s.title, goalType: s.goalType, context: s.context });

function pickTopic(topics: TopicMaterial[], session: MockSession, questionIndex: number): TopicMaterial | null {
  if (session.config.subtype === "behavioral" || !topics.length) return null;
  return topics[(questionIndex - 1) % topics.length];
}

const toTranscript = (msgs: MockMessage[]): TranscriptTurn[] =>
  msgs.filter((m) => m.role !== "system").map((m) => ({ role: m.role as "interviewer" | "candidate", content: m.content }));

/**
 * Run one turn of a mock session and stream it as events.
 * `answer` is null for the opening turn.
 */
export function runTurn(opts: { userId: string; session: MockSession; space: PrepSpace; answer: string | null }) {
  const { userId, session, space, answer } = opts;
  const gen = getGenerator();
  const ctx = { userId };
  const info = spaceInfo(space);
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (e: StreamEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      const db = await getDb();
      try {
        const msgs = await db
          .select()
          .from(schema.mockMessages)
          .where(eq(schema.mockMessages.mockSessionId, session.id))
          .orderBy(asc(schema.mockMessages.createdAt));
        const topics = await loadTopicMaterials(space.id, session.config.topicIds);
        const topicById = new Map(topics.map((t) => [t.id, t]));
        const covered = Array.from(new Set(msgs.map((m) => m.meta.topicName).filter((x): x is string => !!x)));

        let directive: InterviewerInput["directive"];
        let nextIndex: number;
        let nextIsFollowUp = false;
        let nextTopic: TopicMaterial | null = null;
        let finished = false;

        const lastInterviewer = [...msgs].reverse().find((m) => m.role === "interviewer");

        if (!lastInterviewer) {
          nextIndex = 1;
          nextTopic = pickTopic(topics, session, 1);
          directive = { kind: "open", topic: nextTopic, questionIndex: 1 };
        } else {
          if (answer === null) throw new Error("An answer is required.");
          const q = lastInterviewer.meta.questionIndex ?? 1;
          const [cand] = await db
            .insert(schema.mockMessages)
            .values({ mockSessionId: session.id, role: "candidate", content: answer, meta: { questionIndex: q, topicId: lastInterviewer.meta.topicId ?? null } })
            .returning();
          send({ type: "candidate", id: cand.id });

          const forQuestion = [...msgs.filter((m) => m.meta.questionIndex === q), cand];
          const main = forQuestion.find((m) => m.role === "interviewer" && !m.meta.isFollowUp) ?? lastInterviewer;
          const topic = lastInterviewer.meta.topicId ? topicById.get(lastInterviewer.meta.topicId) ?? null : null;
          const alreadyFollowedUp = forQuestion.some((m) => m.role === "interviewer" && m.meta.isFollowUp);

          const graded = await gen.gradeMockAnswer(ctx, {
            space: info,
            config: session.config,
            topic,
            question: main.content,
            exchange: toTranscript(forQuestion.filter((m) => m.id !== main.id)),
            alreadyFollowedUp,
          });

          // Always keep the grade: if the session ends during a follow-up, this answer still counts.
          // A later grade for the same question (after the follow-up) supersedes it in the report.
          await db.update(schema.mockMessages).set({ meta: { ...cand.meta, feedback: graded.feedback } }).where(eq(schema.mockMessages.id, cand.id));

          if (graded.followUp.needed && !alreadyFollowedUp && graded.followUp.focus.trim()) {
            nextIndex = q;
            nextIsFollowUp = true;
            nextTopic = topic;
            directive = { kind: "follow_up", focus: graded.followUp.focus, topic };
          } else {
            if (session.config.feedbackMode === "each") send({ type: "feedback", messageId: cand.id, feedback: graded.feedback });
            if (q >= session.config.questionCount) {
              finished = true;
              nextIndex = q;
              directive = { kind: "close" };
            } else {
              nextIndex = q + 1;
              nextTopic = pickTopic(topics, session, nextIndex);
              directive = { kind: "next", topic: nextTopic, questionIndex: nextIndex };
            }
          }
        }

        const transcript = toTranscript(msgs);
        if (answer !== null) transcript.push({ role: "candidate", content: answer });
        let text = "";
        for await (const delta of gen.interviewer(ctx, { space: info, config: session.config, transcript, directive, coveredTopics: covered })) {
          text += delta;
          send({ type: "delta", text: delta });
        }
        const [saved] = await db
          .insert(schema.mockMessages)
          .values({
            mockSessionId: session.id,
            role: "interviewer",
            content: text.trim() || "Let's continue.",
            meta: finished
              ? { questionIndex: nextIndex }
              : { questionIndex: nextIndex, isFollowUp: nextIsFollowUp, topicId: nextTopic?.id ?? null, topicName: nextTopic?.name ?? (session.config.subtype === "behavioral" ? "Behavioral" : undefined) },
          })
          .returning();
        send({ type: "done", messageId: saved.id, questionIndex: nextIndex, isFollowUp: nextIsFollowUp, finished });
      } catch (err) {
        console.error("[mock turn]", err);
        send({ type: "error", message: err instanceof Error ? err.message : "Something went wrong" });
      } finally {
        controller.close();
      }
    },
  });
}

export async function finishSession(userId: string, session: MockSession, space: PrepSpace) {
  const db = await getDb();
  const msgs = await db
    .select()
    .from(schema.mockMessages)
    .where(eq(schema.mockMessages.mockSessionId, session.id))
    .orderBy(asc(schema.mockMessages.createdAt));
  // One grade per question: the latest one (a follow-up answer is graded on the whole exchange).
  const byQuestion = new Map<number, MockFeedback>();
  for (const m of msgs) {
    if (m.role === "candidate" && m.meta.feedback) byQuestion.set(m.meta.questionIndex ?? 0, m.meta.feedback);
  }
  const feedback = [...byQuestion.values()];
  const report = feedback.length
    ? await getGenerator().report({ userId }, { space: spaceInfo(space), config: session.config, feedback })
    : {
        overallScore: 0,
        summary: "You ended the session before answering any questions. Start a new session whenever you're ready.",
        strengths: [],
        weakTopics: [],
        nextSteps: ["Start a new mock session and answer at least a few questions"],
        dimensionAverages: [],
      };
  const [updated] = await db
    .update(schema.mockSessions)
    .set({ status: "completed", report, overallScore: report.overallScore, endedAt: new Date() })
    .where(eq(schema.mockSessions.id, session.id))
    .returning();
  return updated;
}
