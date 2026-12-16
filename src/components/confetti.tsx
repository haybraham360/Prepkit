"use client";

import { useMemo } from "react";

const COLORS = ["var(--violet)", "var(--coral)", "var(--mint)", "var(--amber)", "var(--sky)"];

/** A short, one-time burst over its parent (which needs `relative`). Hidden for reduced motion. */
export function Confetti({ pieces = 28 }: { pieces?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => {
        // Deterministic spread so server and client render the same thing.
        const angle = (i / pieces) * Math.PI * 2 + ((i * 37) % 10) / 10;
        const dist = 110 + ((i * 53) % 90);
        return {
          dx: `${Math.round(Math.cos(angle) * dist)}px`,
          dy: `${Math.round(Math.sin(angle) * dist * 0.8 + 60)}px`,
          rot: `${(i * 97) % 540}deg`,
          delay: `${(i % 6) * 25}ms`,
          color: COLORS[i % COLORS.length],
        };
      }),
    [pieces],
  );
  return (
    <div className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{ background: b.color, ["--dx" as string]: b.dx, ["--dy" as string]: b.dy, ["--rot" as string]: b.rot, ["--delay" as string]: b.delay }}
        />
      ))}
    </div>
  );
}
