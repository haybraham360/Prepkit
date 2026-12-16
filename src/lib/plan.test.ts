import { describe, expect, it } from "vitest";
import { planForDay, weekDays, type SpacePlanInput } from "./plan";

const now = new Date(2026, 2, 2, 8, 0); // local time, Mon 2 Mar 2026
const day = (offset: number) => new Date(2026, 2, 2 + offset, 12, 0);
const iso = (offset: number) => {
  const d = day(offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const topic = (id: string, name: string, priority: number, readiness: number | null) => ({
  id,
  name,
  priority,
  readiness,
  cards: { total: 0, reviewed: 0, due: 0 },
  quiz: null,
  mock: null,
});

function space(over: Partial<SpacePlanInput["space"]> = {}, rest: Partial<SpacePlanInput> = {}): SpacePlanInput {
  return {
    space: { id: "s1", title: "Frontend", goalType: "interview", context: {}, status: "ready", ...over },
    topics: [topic("t1", "Hooks", 1, 0.8), topic("t2", "Event loop", 2, 0.2), topic("t3", "CSS", 3, null)],
    cardDue: [],
    ...rest,
  };
}

describe("planForDay", () => {
  it("returns nothing for past days or unready spaces", () => {
    expect(planForDay([space()], day(-1), now)).toEqual([]);
    expect(planForDay([space({ status: "generating" })], day(0), now)).toEqual([]);
    expect(planForDay([space({}, { topics: [] })], day(0), now)).toEqual([]);
  });

  it("starts with the weakest, unstarted topic and alternates quizzes", () => {
    const today = planForDay([space()], day(0), now);
    expect(today.find((i) => i.title.startsWith("Learn"))?.title).toBe("Learn: CSS");
    expect(today.some((i) => i.title.startsWith("Quiz"))).toBe(true);
    const tomorrow = planForDay([space()], day(1), now);
    expect(tomorrow.find((i) => i.title.startsWith("Learn"))?.title).toBe("Learn: Event loop");
    expect(tomorrow.some((i) => i.title.startsWith("Quiz"))).toBe(false);
  });

  it("counts overdue cards today but only that day's cards later", () => {
    const overdue = now.getTime() - 3 * 864e5;
    const tomorrowNoon = day(1).getTime();
    const input = space({}, { cardDue: [overdue, overdue, tomorrowNoon] });
    expect(planForDay([input], day(0), now).find((i) => i.title === "Flashcard review")?.detail).toBe("2 cards due");
    expect(planForDay([input], day(1), now).find((i) => i.title === "Flashcard review")?.detail).toBe("1 card due");
  });

  it("schedules a rehearsal the day before and a light plan on the day", () => {
    const s = space({ context: { date: iso(2) } });
    expect(planForDay([s], day(1), now).find((i) => i.title.startsWith("Mock"))?.detail).toBe("Final full rehearsal");
    const onTheDay = planForDay([s], day(2), now);
    expect(onTheDay).toHaveLength(1);
    expect(onTheDay[0].title).toBe("Interview day — Frontend");
    expect(planForDay([s], day(3), now)).toEqual([]);
  });

  it("sorts items by time", () => {
    const items = planForDay([space({}, { cardDue: [now.getTime()] })], day(0), now);
    expect(items.map((i) => i.time)).toEqual([...items.map((i) => i.time)].sort());
  });
});

describe("weekDays", () => {
  it("returns a centred run of days", () => {
    const days = weekDays(now, 3, 3);
    expect(days).toHaveLength(7);
    expect(days[3].getDate()).toBe(2);
    expect(days[0].getDate()).toBe(27);
  });
});
