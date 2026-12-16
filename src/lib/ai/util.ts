import type { MockFeedback } from "@/lib/db/schema";

export function dimensionAverages(feedback: MockFeedback[]) {
  const sums = new Map<string, { total: number; n: number }>();
  for (const f of feedback)
    for (const s of f.scores) {
      const cur = sums.get(s.dimension) ?? { total: 0, n: 0 };
      cur.total += s.score;
      cur.n++;
      sums.set(s.dimension, cur);
    }
  return Array.from(sums, ([dimension, { total, n }]) => ({ dimension, score: Math.round((total / n) * 10) / 10 }));
}
