import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const PrepContextSchema = z.object({
  role: optionalText(120),
  seniority: optionalText(60),
  company: optionalText(120),
  interviewType: z.enum(["technical", "behavioral", "system_design", "mixed"]).optional(),
  subject: optionalText(120),
  level: optionalText(60),
  examFormat: z.enum(["mcq", "short_answer", "essay", "mixed"]).optional(),
  durationMinutes: z.coerce.number().int().min(5).max(600).optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  notes: optionalText(1000),
});

export const CreatePrepSchema = z.object({
  title: z.string().trim().min(2, "Give it a name").max(120),
  goalType: z.enum(["interview", "exam", "general"]),
  context: PrepContextSchema.optional(),
});

export const UpdatePrepSchema = CreatePrepSchema.partial();

export const QuizConfigSchema = z.object({
  topicIds: z.array(z.string().uuid()).default([]),
  count: z.number().int().min(3).max(30).default(10),
  difficulty: z.enum(["easy", "medium", "hard", "mixed"]).default("mixed"),
  types: z.array(z.enum(["mcq", "true_false", "short_answer", "fill_blank"])).min(1).default(["mcq", "short_answer"]),
  timeLimitMinutes: z.number().int().min(1).max(240).nullable().optional(),
});

export const MockConfigSchema = z.object({
  subtype: z.enum(["technical", "behavioral", "system_design", "mixed", "oral_exam"]),
  questionCount: z.number().int().min(1).max(20).default(10),
  feedbackMode: z.enum(["each", "end"]).default("each"),
  topicIds: z.array(z.string().uuid()).optional(),
});

export const CardInputSchema = z.object({
  front: z.string().trim().min(1).max(2000),
  back: z.string().trim().min(1).max(4000),
  topicId: z.string().uuid().nullable().optional(),
  type: z.enum(["qa", "term", "cloze", "code"]).default("qa"),
});
