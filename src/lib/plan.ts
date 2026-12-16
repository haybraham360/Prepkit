import type { PrepSpace } from "@/lib/db/schema";
import type { TopicReadiness } from "@/lib/data/queries";

export type PlanItem = {
  time: string;
  title: string;
  detail: string;
  href: string;
  tone: "violet" | "coral" | "sky" | "mint" | "amber";
  spaceTitle: string;
  minutes: number;
};

export type SpacePlanInput = {
  space: Pick<PrepSpace, "id" | "title" | "goalType" | "context" | "status">;
  topics: TopicReadiness[];
  /** card due timestamps (ms) */
  cardDue: number[];
};

export const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

/**
 * A simple, deterministic study plan: daily card reviews, one topic to learn per day
 * (weakest and highest-priority first), regular quizzes and mock sessions, all fitted
 * to the days left before the interview/exam date.
 */
export function planForDay(inputs: SpacePlanInput[], day: Date, now = new Date()): PlanItem[] {
  const items: PlanItem[] = [];
  const d0 = startOfDay(day);
  const today = startOfDay(now);
  const offset = Math.round((d0.getTime() - today.getTime()) / 864e5);
  if (offset < 0) return [];
  const endOfDay = d0.getTime() + 864e5;

  for (const { space, topics, cardDue } of inputs) {
    if (space.status !== "ready" || !topics.length) continue;
    const base = `/prep/${space.id}`;
    const target = space.context.date ? startOfDay(new Date(space.context.date + "T00:00:00")) : null;
    const daysLeft = target ? Math.round((target.getTime() - d0.getTime()) / 864e5) : null;
    if (daysLeft !== null && daysLeft < 0) continue;
    const what = space.goalType === "exam" ? "exam" : space.goalType === "interview" ? "interview" : "test";

    if (daysLeft === 0) {
      items.push({
        time: "09:00",
        title: `${space.goalType === "exam" ? "Exam" : space.goalType === "interview" ? "Interview" : "Test"} day — ${space.title}`,
        detail: "Skim your must-know list, then rest. You've prepared for this.",
        href: `${base}/learn`,
        tone: "coral",
        spaceTitle: space.title,
        minutes: 15,
      });
      continue;
    }

    const due = cardDue.filter((t) => (offset === 0 ? t < endOfDay : t >= d0.getTime() && t < endOfDay)).length;
    if (due > 0) {
      items.push({
        time: "08:00",
        title: "Flashcard review",
        detail: `${due} card${due === 1 ? "" : "s"} due`,
        href: `${base}/flashcards`,
        tone: "amber",
        spaceTitle: space.title,
        minutes: Math.max(5, Math.round(due * 0.5)),
      });
    }

    // weakest, highest-priority topics first
    const order = [...topics].sort((a, b) => (a.readiness ?? -1) - (b.readiness ?? -1) || a.priority - b.priority);
    const topic = order[offset % order.length];
    items.push({
      time: "10:00",
      title: `Learn: ${topic.name}`,
      detail: topic.readiness === null ? "Not started yet" : `Readiness ${Math.round(topic.readiness * 100)}%`,
      href: `${base}/learn#t-${topic.id}`,
      tone: "violet",
      spaceTitle: space.title,
      minutes: 25,
    });

    if (offset % 2 === 0) {
      items.push({
        time: "14:00",
        title: `Quiz: ${topic.name}`,
        detail: "10 questions, graded instantly",
        href: `${base}/quiz?topic=${topic.id}`,
        tone: "sky",
        spaceTitle: space.title,
        minutes: 15,
      });
    }
    if ((daysLeft !== null && (daysLeft === 1 || daysLeft % 3 === 0)) || (daysLeft === null && offset % 3 === 2)) {
      items.push({
        time: "16:00",
        title: `Mock ${what}`,
        detail: daysLeft === 1 ? "Final full rehearsal" : "Practise answering out loud",
        href: `${base}/mock`,
        tone: "mint",
        spaceTitle: space.title,
        minutes: 30,
      });
    }
  }
  return items.sort((a, b) => a.time.localeCompare(b.time));
}

export function weekDays(from = new Date(), before = 3, after = 3) {
  const s = startOfDay(from);
  return Array.from({ length: before + after + 1 }, (_, i) => new Date(s.getTime() + (i - before) * 864e5));
}
