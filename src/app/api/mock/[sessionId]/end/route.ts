import { handler } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/session";
import { requireOwnedMockSession } from "@/lib/data/access";
import { finishSession } from "@/lib/mock/session";

export const maxDuration = 300;

export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/mock/[sessionId]/end">) => {
  const user = await requireApiUser();
  const { sessionId } = await ctx.params;
  const { session, space } = await requireOwnedMockSession(user.id, sessionId);
  if (session.status === "completed") return Response.json({ report: session.report });
  const updated = await finishSession(user.id, session, space);
  return Response.json({ report: updated.report });
});
