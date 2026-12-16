import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { loadUserSpaces } from "@/lib/data/overview";
import { planForDay, weekDays } from "@/lib/plan";
import { PlanTimeline, WeekStrip } from "@/components/schedule";
import { PageTitle, Panel } from "@/components/ui";

export const metadata: Metadata = { title: "Schedule" };

export default async function SchedulePage(props: PageProps<"/schedule">) {
  const user = await requireUser();
  const { day } = await props.searchParams;
  const parsed = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(day + "T00:00:00") : new Date();
  const selected = isNaN(parsed.getTime()) ? new Date() : parsed;
  const { rows, planInputs } = await loadUserSpaces(user.id);
  const items = planForDay(planInputs, selected);
  const marked = new Set(rows.map((r) => r.space.context.date).filter((d): d is string => !!d));
  const today = new Date();
  const isToday = selected.toDateString() === today.toDateString();
  const isPast = selected < new Date(today.toDateString());
  const totalMin = items.reduce((n, i) => n + i.minutes, 0);

  return (
    <>
      <PageTitle
        title="My schedule"
        sub={selected.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }) + (items.length ? ` · about ${totalMin} minutes` : "")}
      />
      <Panel className="mb-6 p-3 sm:p-4">
        <WeekStrip days={weekDays(selected, 3, 3)} selected={selected} marked={marked} />
      </Panel>
      <PlanTimeline
        items={items}
        isToday={isToday}
        emptyText={
          isPast
            ? "This day has passed. Pick today or a future day to see your plan."
            : rows.length
              ? "Nothing scheduled for this day. Add an interview or exam date to a Prep Space for a day-by-day plan."
              : "Create a Prep Space and your study plan will appear here."
        }
      />
    </>
  );
}
