import { notFound } from "next/navigation";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { getOwnedQuiz } from "@/lib/data/access";
import { getDb, schema } from "@/lib/db";
import { getSourceMap } from "@/lib/data/queries";
import { QuizRunner, type RunnerQuestion } from "./runner";

export default async function QuizRun(props: PageProps<"/prep/[id]/quiz/[quizId]">) {
  const user = await requireUser();
  const { id, quizId } = await props.params;
  const row = await getOwnedQuiz(user.id, quizId);
  if (!row || row.space.id !== id) notFound();
  const db = await getDb();
  const qs = await db.select().from(schema.questions).where(eq(schema.questions.quizId, quizId)).orderBy(asc(schema.questions.position));
  const attempts = qs.length
    ? await db.select().from(schema.attempts).where(inArray(schema.attempts.questionId, qs.map((q) => q.id))).orderBy(desc(schema.attempts.createdAt))
    : [];
  const sources = await getSourceMap(id);
  const latest = new Map<string, (typeof attempts)[number]>();
  for (const a of attempts) if (!latest.has(a.questionId)) latest.set(a.questionId, a);

  // Answers are only sent for questions that were already attempted.
  const questions: RunnerQuestion[] = qs.map((q) => {
    const a = latest.get(q.id);
    return {
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      marks: q.marks,
      result: a
        ? {
            answer: a.answer,
            score: a.score,
            feedback: a.feedback,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
            modelAnswer: q.modelAnswer,
            sources: q.sourceChunkIds.map((s) => sources.get(s)).filter((s) => !!s),
          }
        : null,
    };
  });

  return <QuizRunner spaceId={id} title={row.quiz.title} questions={questions} timeLimitMinutes={row.quiz.config.timeLimitMinutes ?? null} startedAt={row.quiz.createdAt.toISOString()} />;
}
