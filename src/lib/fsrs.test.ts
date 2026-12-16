import { describe, expect, it } from "vitest";
import { formatInterval, previewIntervals, review, reviveCard, serializeCard } from "./fsrs";

const now = new Date("2026-03-01T09:00:00Z");

describe("review", () => {
  it("schedules a new card further out for better ratings", () => {
    const again = review(null, 1, now).dueAt.getTime();
    const good = review(null, 3, now).dueAt.getTime();
    const easy = review(null, 4, now).dueAt.getTime();
    expect(again).toBeLessThan(good);
    expect(good).toBeLessThan(easy);
    expect(again).toBeGreaterThanOrEqual(now.getTime());
  });

  it("round-trips through JSON storage", () => {
    const { state } = review(null, 3, now);
    const stored = JSON.parse(JSON.stringify(state));
    const card = reviveCard(stored);
    expect(card.due).toBeInstanceOf(Date);
    expect(card.last_review).toBeInstanceOf(Date);
    expect(serializeCard(card)).toEqual(stored);
  });

  it("grows the interval on repeated Good reviews", () => {
    let state: Record<string, unknown> | null = null;
    let at = now;
    const gaps: number[] = [];
    for (let i = 0; i < 4; i++) {
      const r = review(state, 3, at);
      gaps.push(r.dueAt.getTime() - at.getTime());
      state = JSON.parse(JSON.stringify(r.state));
      at = r.dueAt;
    }
    expect(gaps[3]).toBeGreaterThan(gaps[1]);
  });
});

describe("previewIntervals", () => {
  it("gives a label for every rating", () => {
    const p = previewIntervals(null, now);
    expect(Object.keys(p)).toEqual(["1", "2", "3", "4"]);
    for (const v of Object.values(p)) expect(v).toMatch(/^\d+(\.\d)?(m|h|d|mo|y)$/);
  });
});

describe("formatInterval", () => {
  it.each([
    [0, "1m"],
    [10 * 60e3, "10m"],
    [3 * 3600e3, "3h"],
    [4 * 864e5, "4d"],
    [90 * 864e5, "3mo"],
    [500 * 864e5, "1.4y"],
  ])("%i ms -> %s", (ms, out) => {
    expect(formatInterval(ms)).toBe(out);
  });
});
