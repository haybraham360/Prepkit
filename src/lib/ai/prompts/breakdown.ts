import { z } from "zod";
import type { BreakdownDraft, ChunkInput, SpaceInfo, TopicDraft } from "../types";
import { GROUNDING_RULES, describeSpace, labelChunks } from "./shared";

export const BreakdownSchema = z.object({
  summary: z.string().describe("1-2 sentence summary"),
  explanation: z.string().describe("Plain-language explanation, 2-4 short paragraphs, as if teaching a smart beginner"),
  key_points: z.array(
    z.object({
      content: z.string().describe("One self-contained fact or concept"),
      importance: z.number().int().describe("5 = must know for the goal, 1 = nice to know"),
      source_refs: z.array(z.string()),
    }),
  ),
  pitfalls: z.array(z.string()).describe("Common mistakes or misconceptions"),
  examples: z.array(z.string()).describe("Concrete examples; code allowed in markdown fences"),
});

export function breakdownPrompt(space: SpaceInfo, topic: TopicDraft, chunks: ChunkInput[]) {
  const { text, resolve } = labelChunks(chunks, 4000, 60_000);
  const system = `You are an expert tutor writing a focused study breakdown of one topic.
${GROUNDING_RULES}`;
  const prompt = `${describeSpace(space)}

Topic: ${topic.name}
${topic.summary}

${
  chunks.length
    ? `<material>\n${text}\n</material>`
    : "No material was uploaded for this topic: use standard general knowledge and leave every source_refs list empty."
}

Write the breakdown: summary, explanation in simple terms, 5-8 key points (ranked by importance for the goal), 2-4 pitfalls/misconceptions, and 1-3 examples.`;
  return { system, prompt, resolve };
}

export function toBreakdown(out: z.infer<typeof BreakdownSchema>, resolve: (r: string[]) => string[]): BreakdownDraft {
  return {
    summary: out.summary.trim(),
    explanation: out.explanation.trim(),
    keyPoints: out.key_points.slice(0, 10).map((k) => ({
      content: k.content.trim(),
      importance: Math.min(5, Math.max(1, Math.round(k.importance || 3))),
      sourceIds: resolve(k.source_refs),
    })),
    pitfalls: out.pitfalls.slice(0, 5),
    examples: out.examples.slice(0, 4),
  };
}

export const OverviewSchema = z.object({
  overview: z.string().describe("Plain-language overview of what the material covers and how to approach it, 1-2 short paragraphs"),
});

export function overviewPrompt(space: SpaceInfo, topics: { name: string; summary: string }[]) {
  return {
    system: `You are a calm, encouraging study coach.\n${GROUNDING_RULES}`,
    prompt: `${describeSpace(space)}

Topic map:
${topics.map((t, i) => `${i + 1}. ${t.name} — ${t.summary}`).join("\n")}

Write a short overview of what this preparation covers and where the learner should focus first.`,
  };
}
