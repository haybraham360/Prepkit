import { createEmptyCard, fsrs, Rating, type Card, type Grade } from "ts-fsrs";

const scheduler = fsrs({ enable_fuzz: true, request_retention: 0.9 });

export type ReviewRating = 1 | 2 | 3 | 4; // Again, Hard, Good, Easy
export const RATING_LABELS: Record<ReviewRating, string> = { 1: "Again", 2: "Hard", 3: "Good", 4: "Easy" };

type Stored = Record<string, unknown> | null | undefined;

/** Rebuild a ts-fsrs Card from its JSON form (dates come back as strings). */
export function reviveCard(stored: Stored, now = new Date()): Card {
  if (!stored) return createEmptyCard(now);
  const c = stored as Record<string, unknown>;
  return {
    ...(c as unknown as Card),
    due: new Date(c.due as string),
    last_review: c.last_review ? new Date(c.last_review as string) : undefined,
  } as Card;
}

export function serializeCard(card: Card): Record<string, unknown> {
  return {
    ...card,
    due: card.due.toISOString(),
    last_review: card.last_review ? new Date(card.last_review).toISOString() : null,
  };
}

/** Apply a rating; returns the new state and when the card is next due. */
export function review(stored: Stored, rating: ReviewRating, now = new Date()) {
  const card = reviveCard(stored, now);
  const grade = rating as unknown as Grade; // 1..4 map to Rating.Again..Rating.Easy
  const { card: next } = scheduler.next(card, now, grade);
  return { state: serializeCard(next), dueAt: next.due };
}

/** Preview the interval each rating would give, for button hints ("10m", "3d"). */
export function previewIntervals(stored: Stored, now = new Date()): Record<ReviewRating, string> {
  const card = reviveCard(stored, now);
  const out = {} as Record<ReviewRating, string>;
  for (const r of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as const) {
    const { card: next } = scheduler.next(card, now, r as unknown as Grade);
    out[r as unknown as ReviewRating] = formatInterval(next.due.getTime() - now.getTime());
  }
  return out;
}

export function formatInterval(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min}m`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d`;
  const mo = Math.round(d / 30);
  if (mo < 12) return `${mo}mo`;
  return `${(d / 365).toFixed(1)}y`;
}
