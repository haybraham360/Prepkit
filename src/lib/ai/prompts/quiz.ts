import { z } from "zod";
import type { QuizConfig } from "@/lib/db/schema";
import type { QuestionDraft, SpaceInfo, TopicMaterial } from "../types";
import { GROUNDING_RULES, describeSpace, topicsMaterial } from "./shared";

export const QuizSchema = z.object({
  questions: z.array(
    z.object({
      type: z.enum(["mcq", "true_false", "short_answer", "fill_blank"]),
      topic_index: z.number().int().describe("Index of the topic in the topic list (0-based)"),
      prompt: z.string().describe("fill_blank: include ____ where the answer goes"),
      options: z.array(z.string()).describe("mcq: exactly 4 options. true_false: [\"True\",\"False\"]. Otherwise empty."),
      correct_answer: z.string().describe("mcq/true_false: exact text of the correct option. fill_blank: the missing word(s). short_answer: a one-line ideal answer"),
      explanation: z.string().describe("Why the answer is right (and why tempting wrong options are wrong)"),
      model_answer: z.string().describe("short_answer: what a strong answer says, 2-4 sentences. Others: same as explanation"),
      rubric: z.array(z.object({ criterion: z.string(), points: z.number().int() })).describe("short_answer: 2-4 criteria whose points sum to marks. Others: empty"),
      marks: z.number().int(),
      source_refs: z.array(z.string()),
    }),
  ),
});

export function quizPrompt(space: SpaceInfo, topics: TopicMaterial[], config: QuizConfig) {
  const { text, resolve } = topicsMaterial(topics);
  return {
    system: `You are an experienced examiner writing fair, unambiguous practice questions with clear explanations.
${GROUNDING_RULES}`,
    prompt: `${describeSpace(space)}

Topics:
${topics.map((t, i) => `${i}. ${t.name}${t.isGeneral ? " (general knowledge)" : ""} — key points: ${t.keyPoints.slice(0, 6).join("; ")}`).join("\n")}

<material>
${text || "(no material — general knowledge only, empty source_refs)"}
</material>

Write exactly ${config.count} questions.
- Allowed types: ${config.types.join(", ")} (spread across them).
- Difficulty: ${config.difficulty}.
- Spread questions across the topics.
- MCQ distractors must be plausible; never "all of the above".
- Marks: 1 for mcq/true_false/fill_blank, 2-5 for short_answer.`,
    resolve,
  };
}

export function toQuestions(
  out: z.infer<typeof QuizSchema>,
  resolve: (r: string[]) => string[],
  topics: TopicMaterial[],
  allowed: QuizConfig["types"],
): QuestionDraft[] {
  return out.questions
    .filter((q) => allowed.includes(q.type))
    .map((q): QuestionDraft | null => {
      let options: string[] | null = null;
      let correct = q.correct_answer.trim();
      if (q.type === "mcq") {
        options = q.options.slice(0, 4);
        // the correct answer must be one of the options
        const hit = options.find((o) => o.trim().toLowerCase() === correct.toLowerCase());
        if (!hit) return null;
        correct = hit;
      }
      if (q.type === "true_false") {
        options = ["True", "False"];
        correct = /^t/i.test(correct) ? "True" : "False";
      }
      const marks = Math.max(1, Math.min(10, q.marks || 1));
      return {
        type: q.type,
        prompt: q.prompt.trim(),
        options,
        correctAnswer: correct,
        explanation: q.explanation.trim(),
        modelAnswer: (q.model_answer || q.explanation).trim(),
        rubric: q.type === "short_answer" ? q.rubric : [],
        marks,
        topicId: topics[q.topic_index]?.id ?? null,
        sourceIds: resolve(q.source_refs),
      };
    })
    .filter((q): q is QuestionDraft => q !== null);
}
