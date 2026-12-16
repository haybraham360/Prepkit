import { z } from "zod";
import { handler, readJson } from "@/lib/api";
import { HttpError, requireApiUser } from "@/lib/auth/session";
import { requireOwnedMockSession } from "@/lib/data/access";
import { runTurn } from "@/lib/mock/session";

export const maxDuration = 300;

const Body = z.object({ content: z.string().max(10000).nullable().default(null) });

/** Send an answer (or null to open the session) → NDJSON stream of feedback + interviewer deltas. */
export const POST = handler(async (req: Request, ctx: RouteContext<"/api/mock/[sessionId]/message">) => {
  const user = await requireApiUser();
  const { sessionId } = await ctx.params;
  const { session, space } = await requireOwnedMockSession(user.id, sessionId);
  if (session.status !== "active") throw new HttpError(409, "This session has ended.");
  const { content } = await readJson(req, Body);
  const answer = content?.trim() ? content.trim() : null;
  const stream = runTurn({ userId: user.id, session, space, answer });
  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform" },
  });
});
