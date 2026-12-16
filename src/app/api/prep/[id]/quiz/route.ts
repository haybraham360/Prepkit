import { getDb, schema } from "@/lib/db";
import { handler, readJson } from "@/lib/api";
import { HttpError, requireApiUser } from "@/lib/auth/session";
import { requireOwnedSpace } from "@/lib/data/access";
import { loadTopicMaterials } from "@/lib/data/queries";
import { getGenerator } from "@/lib/ai";
import { QuizConfigSchema } from "@/lib/validation";

export const maxDuration = 300;

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/prep/[id]/quiz">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const space = await requireOwnedSpace(user.id, id);
  const config = await readJson(req, QuizConfigSchema);
  const topics = await loadTopicMaterials(id, config.topicIds.length ? config.topicIds : undefined);
  if (!topics.length) throw new HttpError(400, "Generate your study kit first — there are no topics yet.");

  const drafts = await getGenerator().quiz(
    { userId: user.id },
    { title: space.title, goalType: space.goalType, context: space.context },
    topics,
    config,
  );
  if (!drafts.length) throw new HttpError(422, "Couldn't build questions from this material. Try other question types or topics.");

  const db = await getDb();
  const names = config.topicIds.length ? topics.map((t) => t.name).join(", ") : "All topics";
  const [quiz] = await db
    .insert(schema.quizzes)
    .values({ prepSpaceId: id, title: `${names.length > 60 ? names.slice(0, 57) + "…" : names} · ${drafts.length} questions`, config })
    .returning();
  await db.insert(schema.questions).values(
    drafts.map((q, i) => ({
      quizId: quiz.id,
      prepSpaceId: id,
      position: i,
      type: q.type,
      prompt: q.prompt,
      options: q.options,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      modelAnswer: q.modelAnswer,
      rubric: q.rubric,
      marks: q.marks,
      topicId: q.topicId,
      sourceChunkIds: q.sourceIds,
    })),
  );
  return Response.json({ quizId: quiz.id }, { status: 201 });
});
