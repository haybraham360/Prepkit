import { z } from "zod";
import type { GradeInput, MockGradeInput, ReportInput, SpaceInfo } from "../types";
import { GROUNDING_RULES, describeSpace, labelChunks } from "./shared";

export const GradeSchema = z.object({
  criteria: z.array(
    z.object({ criterion: z.string(), awarded: z.number(), max: z.number(), reason: z.string() }),
  ),
  verdict: z.enum(["correct", "partial", "incorrect"]),
  explanation: z.string().describe("2-3 sentences of feedback addressed to the learner"),
  missing: z.array(z.string()).describe("Key ideas the answer missed"),
});

export function gradePrompt(space: SpaceInfo, input: GradeInput) {
  const rubric = input.rubric.length
    ? input.rubric.map((r) => `- ${r.criterion} (${r.points} pt)`).join("\n")
    : "- Captures the correct answer (1 pt)";
  return {
    system: `You are a fair, encouraging examiner. Grade by meaning, not exact wording: accept synonyms, paraphrases and minor spelling errors. Be strict about factual errors.`,
    prompt: `${describeSpace(space)}

Question: ${input.prompt}
Reference answer: ${input.correctAnswer}
Model answer: ${input.modelAnswer}
Rubric:
${rubric}

Learner's answer:
"""
${input.answer}
"""

Award points per rubric criterion (0..max, halves allowed) and give feedback.`,
  };
}

export const MockGradeSchema = z.object({
  scores: z.array(
    z.object({
      dimension: z.enum(["accuracy", "depth", "clarity", "structure", "communication"]),
      score: z.number().int().describe("1-5"),
      reason: z.string(),
    }),
  ),
  did_well: z.array(z.string()),
  missing: z.array(z.string()),
  model_answer: z.string().describe("What a strong candidate would say, in first person, 80-180 words"),
  talking_points: z.array(z.string()).describe("3-5 short bullets to remember"),
  follow_up_needed: z.boolean().describe("True if the answer was vague, incomplete or invites a probing follow-up"),
  follow_up_focus: z.string().describe("What a follow-up should probe; empty if none"),
});

export function mockGradePrompt(input: MockGradeInput) {
  const { text } = labelChunks(input.topic?.chunks ?? [], 2500, 30_000);
  const behavioral = input.config.subtype === "behavioral";
  const exam = input.config.subtype === "oral_exam";
  return {
    system: `You are a senior ${exam ? "examiner" : "interviewer"} giving honest, specific, constructive feedback on one answer.
Score each of: accuracy, depth, clarity, structure, communication from 1 (poor) to 5 (excellent).${
      behavioral ? "\nFor behavioral answers, judge structure against STAR (Situation, Task, Action, Result) and reward concrete, measurable results." : ""
    }
${GROUNDING_RULES}`,
    prompt: `${describeSpace(input.space)}
Session type: ${input.config.subtype.replace("_", " ")}
Topic: ${input.topic?.name ?? "General"}

${text ? `<material>\n${text}\n</material>\n` : ""}
Question: ${input.question}

Exchange for this question:
${input.exchange.map((t) => `${t.role === "candidate" ? "CANDIDATE" : "INTERVIEWER"}: ${t.content}`).join("\n")}

${input.alreadyFollowedUp ? "A follow-up was already asked for this question: set follow_up_needed to false." : "Decide whether one probing follow-up question is warranted."}`,
  };
}

export const ReportSchema = z.object({
  overall_score: z.number().describe("1-5, can be fractional"),
  summary: z.string().describe("2-3 sentences addressed to the candidate"),
  strengths: z.array(z.string()),
  weak_topics: z.array(z.object({ name: z.string(), reason: z.string() })),
  next_steps: z.array(z.string()).describe("3-5 concrete practice suggestions"),
});

export function reportPrompt(input: ReportInput) {
  return {
    system: `You are a supportive coach writing an end-of-session report. Be specific and honest; reference actual answers.`,
    prompt: `${describeSpace(input.space)}
Session type: ${input.config.subtype.replace("_", " ")}

Per-question feedback:
${input.feedback
  .map(
    (f, i) =>
      `Q${i + 1} [${f.topicName}] ${f.question}\n  overall ${f.overall}/5; ${f.scores.map((s) => `${s.dimension} ${s.score}`).join(", ")}\n  well: ${f.didWell.join("; ")}\n  missing: ${f.missing.join("; ")}`,
  )
  .join("\n")}

Write the report.`,
  };
}
