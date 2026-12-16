import Link from "next/link";
import { ArrowUpRight, Briefcase, GraduationCap, BookOpen } from "lucide-react";
import type { GenerationJob, PrepSpace } from "@/lib/db/schema";
import { cn, daysUntil, GOAL_LABEL, SPACE_COLORS } from "@/lib/utils";
import { JobProgress } from "./job-progress";

const ICON = { interview: Briefcase, exam: GraduationCap, general: BookOpen };

export function SpaceCard({
  space,
  topicCount,
  cardCount,
  due,
  readiness,
  job,
}: {
  space: PrepSpace;
  topicCount: number;
  cardCount: number;
  due: number;
  readiness: number | null;
  job: GenerationJob | null;
}) {
  const Icon = ICON[space.goalType];
  const days = daysUntil(space.context.date);
  const color = SPACE_COLORS[space.color] ?? SPACE_COLORS.violet;
  const sub = space.goalType === "interview" ? space.context.role : space.goalType === "exam" ? space.context.subject : null;
  const busy = job && (job.status === "queued" || job.status === "running");

  return (
    <article className="lift relative flex flex-col rounded-[28px] bg-gradient-to-br from-violet-soft to-panel p-5 shadow-soft ring-1 ring-line/60 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <span className={cn("grid size-11 place-items-center rounded-full text-white", color.bg)}>
          <Icon className="size-5" aria-hidden />
        </span>
        <span className="rounded-full bg-panel px-3 py-1.5 text-sm font-bold text-ink shadow-soft">
          {readiness === null ? "New" : `${Math.round(readiness * 100)}% ready`}
        </span>
      </div>
      <h3 className="mt-6 text-2xl font-bold leading-tight tracking-tight sm:text-[26px]">
        <Link href={`/prep/${space.id}`} className="after:absolute after:inset-0 after:rounded-[28px] focus:outline-none">
          {space.title}
        </Link>
      </h3>
      <p className="mt-1 text-sm text-muted">
        {GOAL_LABEL[space.goalType]}
        {sub ? ` for ${sub}` : ""}
      </p>
      {busy ? (
        <div className="relative z-10 mt-5">
          <JobProgress initial={job} spaceId={space.id} compact />
        </div>
      ) : (
        <div className="mt-6 flex items-end justify-between gap-3">
          <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
            <div>
              <dt className="text-muted">Topics</dt>
              <dd className="font-bold">{topicCount}</dd>
            </div>
            <div>
              <dt className="text-muted">Cards due</dt>
              <dd className="font-bold">
                {due}
                <span className="font-medium text-muted"> / {cardCount}</span>
              </dd>
            </div>
            {days !== null && (
              <div>
                <dt className="text-muted">{space.goalType === "exam" ? "Exam" : space.goalType === "interview" ? "Interview" : "Date"}</dt>
                <dd className={cn("font-bold", days <= 3 && days >= 0 && "text-coral")}>
                  {days > 1 ? `in ${days} days` : days === 1 ? "tomorrow" : days === 0 ? "today" : "passed"}
                </dd>
              </div>
            )}
          </dl>
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-panel text-ink shadow-soft" aria-hidden>
            <ArrowUpRight className="size-5" />
          </span>
        </div>
      )}
    </article>
  );
}
