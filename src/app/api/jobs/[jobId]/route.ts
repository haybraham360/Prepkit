import { handler } from "@/lib/api";
import { HttpError, requireApiUser } from "@/lib/auth/session";
import { getOwnedSpace, isUuid } from "@/lib/data/access";
import { readJob } from "@/lib/kit/pipeline";

export const GET = handler(async (_req: Request, ctx: RouteContext<"/api/jobs/[jobId]">) => {
  const user = await requireApiUser();
  const { jobId } = await ctx.params;
  if (!isUuid(jobId)) throw new HttpError(404, "Job not found");
  const job = await readJob(jobId);
  if (!job || !(await getOwnedSpace(user.id, job.prepSpaceId))) throw new HttpError(404, "Job not found");
  return Response.json({ id: job.id, status: job.status, progress: job.progress, stage: job.stage, error: job.error });
});
