import { after } from "next/server";
import { handler } from "@/lib/api";
import { requireApiUser } from "@/lib/auth/session";
import { requireOwnedSpace } from "@/lib/data/access";
import { queueBuildKit, runBuildKit } from "@/lib/kit/pipeline";

export const maxDuration = 300;

/** (Re)generate the study kit in the background; poll GET /api/jobs/:jobId for progress. */
export const POST = handler(async (_req: Request, ctx: RouteContext<"/api/prep/[id]/generate">) => {
  const user = await requireApiUser();
  const { id } = await ctx.params;
  await requireOwnedSpace(user.id, id);
  const { job, reused } = await queueBuildKit(id);
  if (!reused) after(() => runBuildKit(job.id, user.id));
  return Response.json({ jobId: job.id }, { status: 202 });
});
