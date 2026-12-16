import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { and, eq, gte, sql } from "drizzle-orm";
import { env } from "@/lib/env";
import { getDb, schema } from "@/lib/db";
import { HttpError } from "@/lib/auth/session";

let client: Anthropic | null = null;
export function anthropic() {
  client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 2 });
  return client;
}

export type Tier = "fast" | "smart";
export const modelFor = (tier: Tier) => (tier === "fast" ? env.AI_MODEL_FAST : env.AI_MODEL_SMART);

export class AIError extends Error {}

/** Enforce the per-user daily token budget before spending more. */
export async function assertWithinBudget(userId: string) {
  const db = await getDb();
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  const [row] = await db
    .select({ total: sql<number>`coalesce(sum(${schema.aiUsage.inputTokens} + ${schema.aiUsage.outputTokens}), 0)` })
    .from(schema.aiUsage)
    .where(and(eq(schema.aiUsage.userId, userId), gte(schema.aiUsage.createdAt, since)));
  if (Number(row?.total ?? 0) >= env.AI_DAILY_TOKEN_LIMIT) {
    throw new HttpError(429, "You've reached today's AI usage limit. It resets at midnight.");
  }
}

export async function recordUsage(
  userId: string,
  kind: string,
  model: string,
  usage: { input_tokens: number; output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null },
) {
  const db = await getDb();
  await db.insert(schema.aiUsage).values({
    userId,
    kind,
    model,
    inputTokens: usage.input_tokens + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0),
    outputTokens: usage.output_tokens,
  });
}

type SystemBlocks = Anthropic.TextBlockParam[];

/**
 * One structured-output call: Claude's response is constrained to the Zod schema's JSON shape,
 * then validated again with Zod. Invalid output is retried (max 2 retries), as the overview requires.
 */
export async function generateStructured<T extends z.ZodType>(opts: {
  userId: string;
  kind: string;
  tier: Tier;
  system: string | SystemBlocks;
  prompt: string;
  schema: T;
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
}): Promise<z.infer<T>> {
  await assertWithinBudget(opts.userId);
  const model = modelFor(opts.tier);
  let lastError = "unknown error";
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await anthropic().messages.parse({
      model,
      max_tokens: opts.maxTokens ?? 16000,
      system: opts.system,
      messages: [{ role: "user", content: opts.prompt }],
      output_config: {
        format: zodOutputFormat(opts.schema),
        effort: opts.effort ?? (opts.tier === "fast" ? "low" : "medium"),
      },
    });
    await recordUsage(opts.userId, opts.kind, model, res.usage);
    if (res.stop_reason === "refusal") {
      throw new AIError("The AI declined to generate this content. Try different material or wording.");
    }
    if (res.stop_reason === "max_tokens") {
      lastError = "response was cut off (max_tokens)";
      continue;
    }
    const checked = opts.schema.safeParse(res.parsed_output);
    if (checked.success) return checked.data;
    lastError = checked.error.message;
  }
  throw new AIError(`The AI returned invalid output after 3 attempts (${lastError}).`);
}

/** Stream plain text (used for the interviewer). Yields text deltas. */
export async function* streamText(opts: {
  userId: string;
  kind: string;
  tier: Tier;
  system: string | SystemBlocks;
  messages: Anthropic.MessageParam[];
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
}): AsyncGenerator<string> {
  await assertWithinBudget(opts.userId);
  const model = modelFor(opts.tier);
  const stream = anthropic().messages.stream({
    model,
    max_tokens: opts.maxTokens ?? 4000,
    system: opts.system,
    messages: opts.messages,
    output_config: { effort: opts.effort ?? "low" },
  });
  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
      yield event.delta.text;
    }
  }
  const final = await stream.finalMessage();
  await recordUsage(opts.userId, opts.kind, model, final.usage);
  if (final.stop_reason === "refusal") {
    yield "\n\n(Let's move on to the next question.)";
  }
}
