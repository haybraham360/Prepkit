import { z } from "zod";
import type { CardDraft, SpaceInfo, TopicMaterial } from "../types";
import { GROUNDING_RULES, describeSpace, labelChunks } from "./shared";

export const FlashcardsSchema = z.object({
  cards: z.array(
    z.object({
      type: z.enum(["qa", "term", "cloze", "code"]),
      front: z.string().describe("qa: a question. term: the term. cloze: a sentence with the hidden part written as ____. code: a short code snippet in a markdown fence followed by 'What does this do?'"),
      back: z.string().describe("The answer; concise (1-3 sentences)"),
      difficulty: z.enum(["easy", "medium", "hard"]),
      source_refs: z.array(z.string()),
    }),
  ),
});

export function flashcardsPrompt(space: SpaceInfo, topic: TopicMaterial, count: number) {
  const { text, resolve } = labelChunks(topic.chunks, 3000, 40_000);
  const isTech = /develop|engineer|program|software|frontend|backend|react|javascript|python|code|data|devops/i.test(
    `${space.title} ${space.context.role ?? ""} ${space.context.subject ?? ""}`,
  );
  return {
    system: `You write excellent spaced-repetition flashcards: atomic (one fact per card), unambiguous, and testing understanding, not trivia.
${GROUNDING_RULES}`,
    prompt: `${describeSpace(space)}

Topic: ${topic.name}
Key points:
${topic.keyPoints.map((k) => `- ${k}`).join("\n") || "(none)"}

${topic.chunks.length ? `<material>\n${text}\n</material>` : "No material for this topic: use general knowledge and empty source_refs."}

Write exactly ${count} flashcards for this topic. Mix types: mostly qa and term, some cloze${isTech ? ", and code cards where the material has code" : ""}. Vary difficulty.`,
    resolve,
  };
}

export function toCards(out: z.infer<typeof FlashcardsSchema>, resolve: (r: string[]) => string[]): CardDraft[] {
  return out.cards
    .filter((c) => c.front.trim() && c.back.trim())
    .map((c) => ({
      type: c.type,
      front: c.front.trim(),
      back: c.back.trim(),
      difficulty: c.difficulty,
      sourceIds: resolve(c.source_refs),
    }));
}
