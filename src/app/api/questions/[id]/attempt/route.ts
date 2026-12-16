import { and, count, eq, inArray, desc } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/lib/db";
import { handler, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/session";
import { requireOwnedQuestion } from "@/lib/data/access";
import { getGenerator } from "@/lib/ai";
import { offlineGrade } from "@/lib/offline/engine";
import { getSourceMap } from "@/lib/data/queries";

const Body = z.object({ answer: z.string().max(8000) });

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/questions/[id]/attempt">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const { question: q, space } = await requireOwnedQuestion(user.id, id);
  const { answer } = await readJson(req, Body);

  const input = { type: q.type, prompt: q.prompt, options: q.options, correctAnswer: q.correctAnswer, modelAnswer: q.modelAnswer, rubric: q.rubric, answer };
  // Objective questions are graded deterministically; short / near-miss answers go to the AI grader.
  let result = offlineGrade(input) as { score: number; feedback: (typeof schema.attempts.$inferInsert)["feedback"] };
  const needsJudgement = q.type === "short_answer" || (q.type === "fill_blank" && result.score < 1 && answer.trim().length > 0);
  if (needsJudgement && answer.trim()) {
    result = await getGenerator().grade({ userId: user.id }, { title: space.title, goalType: space.goalType, context: space.context }, input);
  }
  if (!answer.trim()) result = { score: 0, feedback: { verdict: "incorrect", explanation: "No answer given." } };

  const db = await getDb();
  const [attempt] = await db
    .insert(schema.attempts)
    .values({ questionId: q.id, userId: user.id, answer, score: result.score, feedback: result.feedback })
    .returning();

  // Mark the quiz complete once every question has an attempt.
  if (q.quizId) {
    const qs = await db.select({ id: schema.questions.id, marks: schema.questions.marks }).from(schema.questions).where(eq(schema.questions.quizId, q.quizId));
    const [{ n }] = await db
      .select({ n: count(schema.attempts.questionId) })
      .from(schema.attempts)
      .where(and(inArray(schema.attempts.questionId, qs.map((x) => x.id)), eq(schema.attempts.userId, user.id)));
    if (Number(n) >= qs.length) {
      const all = await db
        .select()
        .from(schema.attempts)
        .where(inArray(schema.attempts.questionId, qs.map((x) => x.id)))
        .orderBy(desc(schema.attempts.createdAt));
      const latest = new Map<string, number>();
      for (const a of all) if (!latest.has(a.questionId)) latest.set(a.questionId, a.score);
      if (latest.size >= qs.length) {
        const totalMarks = qs.reduce((s, x) => s + x.marks, 0);
        const got = qs.reduce((s, x) => s + (latest.get(x.id) ?? 0) * x.marks, 0);
        await db.update(schema.quizzes).set({ completedAt: new Date(), score: totalMarks ? got / totalMarks : 0 }).where(eq(schema.quizzes.id, q.quizId));
      }
    }
  }

  const sources = await getSourceMap(q.prepSpaceId);
  return Response.json({
    attemptId: attempt.id,
    score: result.score,
    feedback: result.feedback,
    correctAnswer: q.correctAnswer,
    explanation: q.explanation,
    modelAnswer: q.modelAnswer,
    sources: q.sourceChunkIds.map((s) => sources.get(s)).filter(Boolean),
  });
});
