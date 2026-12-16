import { z } from "zod";
import type { ChunkInput, SpaceInfo, TopicDraft } from "../types";
import { GROUNDING_RULES, describeSpace, labelChunks } from "./shared";

export const TopicsSchema = z.object({
  topics: z.array(
    z.object({
      name: z.string().describe("Short topic name, 2-6 words"),
      summary: z.string().describe("One sentence on what this topic covers"),
      priority: z.number().int().describe("1 = most important for the goal, 5 = least"),
      chunk_refs: z.array(z.string()).describe("Refs like C3 of chunks that cover this topic; empty if general knowledge"),
    }),
  ),
});

export function topicsPrompt(space: SpaceInfo, chunks: ChunkInput[]) {
  const system = `You are an expert study coach who organises learning material into a clear topic map.
${GROUNDING_RULES}`;

  if (chunks.length === 0) {
    return {
      system,
      prompt: `${describeSpace(space)}

The learner has not uploaded any material yet. Propose the 6-8 topics they most need to prepare for this goal, using standard general knowledge for this role/subject. Every topic must have an empty chunk_refs list. Order by priority.`,
      resolve: () => [] as string[],
    };
  }

  const { text, resolve } = labelChunks(chunks, 900);
  return {
    system,
    prompt: `${describeSpace(space)}

Below is the learner's material split into chunks. Build a topic map:
- 4 to 10 topics that together cover the material, ordered by priority for the goal.
- Assign every relevant chunk ref to at least one topic (a chunk may belong to several).
- Names should be specific ("React Hooks rules", not "Concepts").

<material>
${text}
</material>`,
    resolve,
  };
}

export function toTopicDrafts(out: z.infer<typeof TopicsSchema>, resolve: (r: string[]) => string[]): TopicDraft[] {
  return out.topics.slice(0, 12).map((t) => {
    const chunkIds = resolve(t.chunk_refs);
    return {
      name: t.name.trim(),
      summary: t.summary.trim(),
      priority: Math.min(5, Math.max(1, Math.round(t.priority || 3))),
      chunkIds,
      isGeneral: chunkIds.length === 0,
    };
  });
}
