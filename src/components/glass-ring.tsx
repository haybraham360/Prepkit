import { cn } from "@/lib/utils";

/** Soft iridescent ring used as a decoration in the dashboard hero panel. */
export function GlassRing({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 200" className={cn("overflow-visible", className)} aria-hidden>
      <defs>
        <linearGradient id="gr-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffd2f3" />
          <stop offset="40%" stopColor="#a996ff" />
          <stop offset="75%" stopColor="#8fe3ff" />
          <stop offset="100%" stopColor="#ffe3b3" />
        </linearGradient>
        <filter id="gr-blur">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <ellipse cx="100" cy="100" rx="78" ry="70" fill="none" stroke="url(#gr-a)" strokeWidth="34" filter="url(#gr-blur)" opacity="0.6" />
      <ellipse cx="100" cy="100" rx="78" ry="70" fill="none" stroke="url(#gr-a)" strokeWidth="26" opacity="0.85" />
      <ellipse cx="96" cy="92" rx="78" ry="66" fill="none" stroke="#fff" strokeWidth="5" opacity="0.6" strokeDasharray="120 400" />
    </svg>
  );
}
