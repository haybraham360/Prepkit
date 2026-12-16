import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type { PlanItem } from "@/lib/plan";
import { cn } from "@/lib/utils";

const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Pill-shaped day picker from the reference design. Marks days with an interview/exam. */
export function WeekStrip({ days, selected, marked, hrefBase = "/schedule" }: { days: Date[]; selected: Date; marked: Set<string>; hrefBase?: string }) {
  return (
    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Choose a day">
      {days.map((d) => {
        const active = isoDay(d) === isoDay(selected);
        const mark = marked.has(isoDay(d));
        return (
          <Link
            key={d.toISOString()}
            href={`${hrefBase}?day=${isoDay(d)}`}
            role="tab"
            aria-selected={active}
            className={cn(
              "relative flex min-w-[56px] flex-1 flex-col items-center rounded-full border py-3 transition",
              active ? "border-violet bg-violet text-white shadow-[0_12px_24px_-12px_var(--violet)]" : "border-line bg-panel text-ink-soft hover:border-violet/40",
            )}
          >
            {active ? (
              <>
                <span className="grid size-10 place-items-center rounded-full bg-panel text-lg font-bold text-ink">{d.getDate()}</span>
                <span className="mt-1.5 text-sm font-semibold">{d.toLocaleDateString("en-GB", { weekday: "short" })}</span>
              </>
            ) : (
              <>
                <span className="text-sm">{d.toLocaleDateString("en-GB", { weekday: "short" })}</span>
                <span className="mt-1 text-xl font-semibold">{d.getDate()}</span>
              </>
            )}
            {mark && <span className={cn("absolute bottom-1.5 size-1.5 rounded-full", active ? "bg-white" : "bg-coral")} aria-label="Interview or exam day" />}
          </Link>
        );
      })}
    </div>
  );
}

const BAR = { violet: "bg-violet", coral: "bg-coral", sky: "bg-sky", mint: "bg-mint", amber: "bg-amber" };

export function PlanTimeline({ items, isToday, emptyText }: { items: PlanItem[]; isToday: boolean; emptyText: string }) {
  if (!items.length) {
    return <p className="rounded-3xl border-2 border-dashed border-line px-5 py-8 text-center text-muted">{emptyText}</p>;
  }
  const slots = Array.from(new Set(items.map((i) => i.time)));
  const nowH = new Date().getHours();
  return (
    <ol className="stagger @container space-y-1">
      {slots.map((slot) => {
        const h = Number(slot.slice(0, 2));
        return (
          <li key={slot}>
            <div className="flex items-center gap-3 py-2">
              <span className="w-[72px] shrink-0 text-sm font-medium text-muted">{formatSlot(slot)}</span>
              <span className="h-px flex-1 border-t border-dashed border-line" />
            </div>
            {isToday && h <= nowH && nowH < h + 2 && <div className="mb-2 ml-[84px] h-0.5 rounded-full bg-coral" aria-label="Now" />}
            <div className="ml-4 grid gap-2 pb-2 @md:ml-[84px] @2xl:grid-cols-2">
              {items
                .filter((i) => i.time === slot)
                .map((i) => (
                  <Link key={i.title + i.spaceTitle} href={i.href} className="group relative flex gap-3 overflow-hidden rounded-2xl bg-panel p-4 pl-5 shadow-soft transition hover:-translate-y-0.5">
                    <span className={cn("absolute inset-y-3 left-0 w-1 rounded-r-full", BAR[i.tone])} aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold leading-snug">{i.title}</p>
                      <p className="mt-0.5 text-sm text-muted">
                        {i.detail} · {i.minutes} min
                      </p>
                      <p className="mt-1 truncate text-xs text-muted/80">{i.spaceTitle}</p>
                    </div>
                    <span className="grid size-8 shrink-0 place-items-center self-end rounded-full bg-panel-soft text-ink transition group-hover:bg-ink group-hover:text-on-ink">
                      <ArrowUpRight className="size-4" aria-hidden />
                    </span>
                  </Link>
                ))}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function formatSlot(s: string) {
  const h = Number(s.slice(0, 2));
  return `${String(((h + 11) % 12) + 1).padStart(2, "0")}:${s.slice(3)} ${h < 12 ? "AM" : "PM"}`;
}

export { isoDay };
