import type { ChunkInput, SpaceInfo, TopicMaterial } from "../types";

export const GROUNDING_RULES = `Grounding rules (follow strictly):
- Base everything on the provided material. Cite the chunk refs (like "C3") you used.
- If the material does not cover something, say "Not covered in your material" rather than guessing.
- When you add standard general knowledge that is NOT in the material (for example common interview questions for the role), return an empty source list for that item; the app will label it "General knowledge — not from your material".
- Never invent facts, numbers, names or quotes.`;

export function describeSpace(space: SpaceInfo): string {
  const c = space.context;
  const lines = [`Prep Space: "${space.title}" — goal: ${space.goalType}`];
  if (space.goalType === "interview") {
    if (c.role) lines.push(`Role: ${c.role}${c.seniority ? ` (${c.seniority})` : ""}`);
    if (c.company) lines.push(`Company: ${c.company}`);
    if (c.interviewType) lines.push(`Interview type: ${c.interviewType.replace("_", " ")}`);
  }
  if (space.goalType === "exam") {
    if (c.subject) lines.push(`Subject: ${c.subject}${c.level ? ` (${c.level})` : ""}`);
    if (c.examFormat) lines.push(`Exam format: ${c.examFormat.replace("_", " ")}`);
    if (c.durationMinutes) lines.push(`Exam duration: ${c.durationMinutes} minutes`);
  }
  if (c.date) lines.push(`Date: ${c.date}`);
  if (c.notes) lines.push(`Learner notes: ${c.notes}`);
  return lines.join("\n");
}

/** Label chunks C1..Cn for the prompt and return a resolver back to real ids. */
export function labelChunks(chunks: ChunkInput[], maxCharsEach = Infinity, maxTotal = 400_000) {
  const refToId = new Map<string, string>();
  const parts: string[] = [];
  let total = 0;
  chunks.forEach((c, i) => {
    const ref = `C${i + 1}`;
    refToId.set(ref, c.id);
    const where = [c.fileName, c.page ? `p. ${c.page}` : null, c.section].filter(Boolean).join(" · ");
    const body = c.content.length > maxCharsEach ? c.content.slice(0, maxCharsEach) + " …" : c.content;
    if (total + body.length > maxTotal) return;
    total += body.length;
    parts.push(`[${ref}] (${where})\n${body}`);
  });
  const resolve = (refs: string[] | undefined) =>
    Array.from(new Set((refs ?? []).map((r) => refToId.get(r.trim().replace(/^\[|\]$/g, ""))).filter((x): x is string => !!x)));
  return { text: parts.join("\n\n---\n\n"), resolve };
}

export function topicsMaterial(topics: TopicMaterial[]) {
  const all = topics.flatMap((t) => t.chunks);
  const unique = Array.from(new Map(all.map((c) => [c.id, c])).values());
  return labelChunks(unique, 3000, 120_000);
}
