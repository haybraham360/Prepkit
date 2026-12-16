import { getDb, schema } from "@/lib/db";
import { handler, readJson } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/session";
import { requireOwnedSpace } from "@/lib/data/access";
import { MockConfigSchema } from "@/lib/validation";

export const POST = handler(async (req: Request, ctx: RouteContext<"/api/prep/[id]/mock">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  const space = await requireOwnedSpace(user.id, id);
  const config = await readJson(req, MockConfigSchema);
  const db = await getDb();
  const [session] = await db
    .insert(schema.mockSessions)
    .values({ prepSpaceId: id, mode: config.subtype === "oral_exam" || space.goalType === "exam" ? "exam" : "interview", config })
    .returning();
  return Response.json({ sessionId: session.id }, { status: 201 });
});
