import { z } from "zod";

const schema = z.object({
  ANTHROPIC_API_KEY: z.string().optional(),
  AI_MODEL_FAST: z.string().min(1).default("claude-haiku-5-5"),
  AI_MODEL_SMART: z.string().min(1).default("claude-opus-5-5"),
  // Set to "offline" to force the built-in heuristic engine even when a key exists.
  AI_MODE: z.enum(["auto", "offline"]).default("auto"),
  AI_DAILY_TOKEN_LIMIT: z.coerce.number().int().positive().default(2_000_000),
  DATABASE_URL: z.string().optional(),
  DATA_DIR: z.string().default(".data"), // relative to the project, or an absolute path
  MAX_UPLOAD_MB: z.coerce.number().positive().default(15),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(
    "Invalid environment variables:\n" +
      parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n"),
  );
}

export const env = parsed.data;

export function aiEnabled() {
  return env.AI_MODE !== "offline" && !!env.ANTHROPIC_API_KEY;
}
