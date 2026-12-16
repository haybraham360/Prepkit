import type { SpaceInfo } from "@/lib/ai/types";
import { FRONTEND_NOTES } from "./frontend";
import { BIOLOGY_NOTES } from "./biology";

export const BEHAVIORAL_NOTES = `# Behavioral Interviews

The STAR method is a structure for answering behavioral questions: Situation, Task, Action and Result. The situation is one or two sentences of context about the team, project and what was at stake. The task is what you personally were responsible for. The action is the specific steps you took, described with "I" rather than "we". The result is the measurable outcome and what you learned.

Interviewers use behavioral questions to predict future behaviour from past behaviour. Prepare five or six stories that can be adapted to many questions: a difficult project, a conflict, a failure, a success you are proud of, and a time you led or mentored someone.

A common mistake is spending most of the answer on the situation. Keep the situation short and spend most of your time on your actions. Another mistake is giving a hypothetical answer ("I would…") instead of a real example.

# Talking About Yourself

The "tell me about yourself" answer is a 60 to 90 second pitch covering your present role, the past experience that led you here, and why you want this job. End with a sentence that connects your strengths to the role you are interviewing for.

When asked about weaknesses, choose a real but manageable weakness and explain the concrete steps you are taking to improve it. When asked why you want to join, refer to specific things about the company's product, mission or engineering culture.
`;

/** Built-in general-knowledge packs, used offline when no material is uploaded. */
export function packsFor(space: SpaceInfo): { name: string; text: string }[] {
  const hay = `${space.title} ${space.context.role ?? ""} ${space.context.subject ?? ""} ${space.context.notes ?? ""}`.toLowerCase();
  const packs: { name: string; text: string }[] = [];
  if (/front|react|javascript|\bjs\b|web|ui|next|typescript|developer|engineer|software/.test(hay))
    packs.push({ name: "Starter pack: Frontend & JavaScript", text: FRONTEND_NOTES });
  if (/bio|cell|gcse|science|genetic|photosynth/.test(hay)) packs.push({ name: "Starter pack: Biology", text: BIOLOGY_NOTES });
  if (space.goalType === "interview" && (space.context.interviewType === "behavioral" || space.context.interviewType === "mixed" || !packs.length))
    packs.push({ name: "Starter pack: Behavioral interviews", text: BEHAVIORAL_NOTES });
  return packs;
}

export { FRONTEND_NOTES, BIOLOGY_NOTES };
