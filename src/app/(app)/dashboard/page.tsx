import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Clock3, NotebookPen, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { loadUserSpaces } from "@/lib/data/overview";
import { userActivity } from "@/lib/data/queries";
import { planForDay, weekDays } from "@/lib/plan";
import { SpaceCard } from "@/components/space-card";
import { PlanTimeline, WeekStrip, isoDay } from "@/components/schedule";
import { GlassRing } from "@/components/glass-ring";
import { Avatar } from "@/components/app-nav";
import { displayName } from "@/lib/utils";
import { LinkButton, SectionTitle, buttonClass } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { CountUp } from "@/components/count-up";
import { loadSamples } from "@/app/actions";
import { aiEnabled } from "@/lib/env";

export const metadata: Metadata = { title: "Home" };

export default async function Dashboard() {
  const user = await requireUser();
  const [{ rows, planInputs }, activity] = await Promise.all([loadUserSpaces(user.id), userActivity(user.id)]);
  const totalDue = rows.reduce((n, r) => n + r.due, 0);
  const today = new Date();
  const plan = planForDay(planInputs, today);
  const marked = new Set(rows.map((r) => r.space.context.date).filter((d): d is string => !!d));

  return (
    <>
      <header className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[30px] leading-tight text-ink sm:text-[34px]">
            Hello{user.name ? <>, <strong className="font-bold">{user.name}</strong></> : null}!
          </h1>
          <p className="mt-1 text-[17px] text-muted">Let&apos;s get you ready, one session at a time.</p>
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle />
          <Link href="/settings" aria-label="Settings">
            <Avatar name={displayName(user)} image={user.image} className="size-11" />
          </Link>
        </div>
      </header>

      <div className="grid gap-6 xl:grid-cols-[1fr_360px] [&>*]:min-w-0">
        <div className="stagger min-w-0 space-y-6">
          <section className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-bg-deep to-violet-soft p-6 shadow-soft sm:p-8">
            <GlassRing className="pointer-events-none absolute -right-10 -top-6 w-48 sm:-right-4 sm:w-56" />
            <div className="relative max-w-sm">
              <h2 className="text-2xl font-bold leading-snug tracking-tight">Turn any material into a full rehearsal</h2>
              <p className="mt-2 text-ink-soft">Notes, docs or a job description in; flashcards, quizzes and a mock {rows.some((r) => r.space.goalType === "exam") ? "exam" : "interview"} out.</p>
              <LinkButton href="/prep/new" className="mt-5">
                <Plus className="size-4" aria-hidden /> New Prep Space
              </LinkButton>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3 sm:gap-4" aria-label="Your stats">
            <StatTile
              icon={<Clock3 className="size-5" aria-hidden />}
              tone="bg-coral"
              value={totalDue}
              unit={totalDue === 1 ? "card" : "cards"}
              label="Due for review today"
              href="/review"
            />
            <StatTile
              icon={<NotebookPen className="size-5" aria-hidden />}
              tone="bg-violet"
              value={activity.quizzesDone + activity.mocksDone}
              unit="done"
              label="Quizzes and mock sessions"
              href="/schedule"
            />
          </section>

          <section>
            <SectionTitle>Your Prep Spaces</SectionTitle>
            {rows.length ? (
              <div className="stagger grid gap-4 md:grid-cols-2">
                {rows.map((r) => (
                  <SpaceCard key={r.space.id} space={r.space} topicCount={r.topicCount} cardCount={r.cardCount} due={r.due} readiness={r.readiness.overall} job={r.job} />
                ))}
              </div>
            ) : (
              <div className="rounded-[28px] border-2 border-dashed border-line p-6 text-center sm:p-10">
                <h3 className="text-lg font-bold">Start your first Prep Space</h3>
                <p className="mx-auto mt-1 max-w-md text-muted">
                  Tell PrepKit what you&apos;re preparing for and add your material. Or load two sample spaces — a frontend interview and a biology exam — to see everything working.
                </p>
                <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
                  <LinkButton href="/prep/new">Create a Prep Space</LinkButton>
                  <form action={loadSamples}>
                    <button className={buttonClass("outline")}>Load sample spaces</button>
                  </form>
                </div>
                {!aiEnabled() && <p className="mt-4 text-xs text-muted">Running in offline mode. Add an Anthropic API key for AI-written kits and interviews.</p>}
              </div>
            )}
          </section>
        </div>

        <aside className="stagger min-w-0 space-y-4">
          <div className="rounded-[32px] bg-panel p-5 shadow-soft">
            <WeekStrip days={weekDays(today, 0, 6).slice(0, 5)} selected={today} marked={marked} />
            <div className="mt-5 flex items-center justify-between">
              <h2 className="text-xl font-bold">Today&apos;s plan</h2>
              <Link href={`/schedule?day=${isoDay(today)}`} className="text-sm font-semibold text-violet hover:underline">
                Full schedule
              </Link>
            </div>
            <div className="mt-2">
              <PlanTimeline items={plan.slice(0, 5)} isToday emptyText="Nothing planned yet. Once a Prep Space is ready, your daily plan appears here." />
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

function StatTile({ icon, tone, value, unit, label, href }: { icon: React.ReactNode; tone: string; value: number; unit: string; label: string; href: string }) {
  return (
    <div className="lift rounded-[28px] bg-panel p-4 shadow-soft sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className={`grid size-11 place-items-center rounded-full text-white ${tone}`}>{icon}</span>
        <p className="text-right">
          <CountUp value={value} className="text-[28px] font-semibold leading-none tabular-nums" /> <span className="text-sm text-muted">{unit}</span>
        </p>
      </div>
      <div className="mt-5 flex items-end justify-between gap-2">
        <p className="text-[15px] leading-snug text-muted">{label}</p>
        <Link href={href} aria-label={label} className="grid size-10 shrink-0 place-items-center rounded-full bg-panel-soft transition hover:bg-ink hover:text-on-ink">
          <ArrowUpRight className="size-5" aria-hidden />
        </Link>
      </div>
    </div>
  );
}
