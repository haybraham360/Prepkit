import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getOwnedSpace } from "@/lib/data/access";
import { Badge } from "@/components/ui";
import { daysUntil, GOAL_LABEL } from "@/lib/utils";
import { SpaceTabs } from "./tabs";

export default async function SpaceLayout(props: LayoutProps<"/prep/[id]">) {
  const user = await requireUser();
  const { id } = await props.params;
  const space = await getOwnedSpace(user.id, id);
  if (!space) notFound();
  const c = space.context;
  const days = daysUntil(c.date);
  const detail = space.goalType === "interview" ? [c.role, c.seniority, c.company].filter(Boolean).join(" · ") : space.goalType === "exam" ? [c.subject, c.level].filter(Boolean).join(" · ") : null;

  return (
    <>
      <header className="mb-5 flex items-start gap-3">
        <Link href="/dashboard" aria-label="Back to home" className="grid size-11 shrink-0 place-items-center rounded-full bg-panel shadow-soft ring-1 ring-line hover:bg-violet-soft">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-[30px]">{space.title}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted">
            <Badge>{GOAL_LABEL[space.goalType]}</Badge>
            {detail && <span>{detail}</span>}
            {days !== null && days >= 0 && (
              <Badge tone={days <= 3 ? "coral" : "sky"}>{days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days to go`}</Badge>
            )}
          </div>
        </div>
      </header>
      <SpaceTabs id={space.id} mockLabel={space.goalType === "exam" ? "Mock exam" : space.goalType === "interview" ? "Mock interview" : "Mock test"} />
      {props.children}
    </>
  );
}
