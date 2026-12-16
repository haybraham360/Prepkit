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
  // Google sign-in (https://console.cloud.google.com/apis/credentials → OAuth client ID, "Web application").
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  // Public URL of the app, used for the Google redirect. Defaults to the request's own origin.
  APP_URL: z.string().url().optional(),
  // "1" enables the email-only test sign-in outside development (automated tests only, never in production use).
  AUTH_TEST_LOGIN: z.enum(["0", "1"]).default("0"),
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

export function googleAuthEnabled() {
  return !!env.GOOGLE_CLIENT_ID && !!env.GOOGLE_CLIENT_SECRET;
}

/** Email-only sign-in without Google: for local development and automated tests. */
export function devLoginEnabled() {
  return process.env.NODE_ENV === "development" || env.AUTH_TEST_LOGIN === "1";
}
