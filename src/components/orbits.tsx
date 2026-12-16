import { cn } from "@/lib/utils";

/**
 * Glassy iridescent rings (the brand mark). Pure SVG so it scales and costs nothing to load.
 * `spin` animates slowly (disabled under prefers-reduced-motion).
 */
export function Orbits({ className, spin = false }: { className?: string; spin?: boolean }) {
  const rings = [0, 60, 120];
  return (
    <svg viewBox="0 0 400 400" className={cn("overflow-visible", className)} aria-hidden>
      <defs>
        <linearGradient id="orb-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f6b3ff" />
          <stop offset="35%" stopColor="#8d7bff" />
          <stop offset="65%" stopColor="#6fd3ff" />
          <stop offset="100%" stopColor="#c9a8ff" />
        </linearGradient>
        <linearGradient id="orb-shine" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        <filter id="orb-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
      </defs>
      <g className={spin ? "orbit-spin" : undefined}>
        {/* soft glow underneath */}
        <g filter="url(#orb-glow)" opacity="0.55">
          {rings.map((r) => (
            <ellipse key={`g${r}`} cx="200" cy="200" rx="150" ry="58" fill="none" stroke="url(#orb-a)" strokeWidth="26" transform={`rotate(${r} 200 200)`} />
          ))}
        </g>
        {/* glass tubes */}
        {rings.map((r) => (
          <g key={r} transform={`rotate(${r} 200 200)`}>
            <ellipse cx="200" cy="200" rx="150" ry="58" fill="none" stroke="url(#orb-a)" strokeWidth="20" opacity="0.9" />
            <ellipse cx="200" cy="196" rx="150" ry="56" fill="none" stroke="url(#orb-shine)" strokeWidth="6" opacity="0.8" />
          </g>
        ))}
        <circle cx="200" cy="200" r="16" fill="url(#orb-a)" />
        <circle cx="195" cy="194" r="5" fill="#fff" opacity="0.85" />
      </g>
    </svg>
  );
}

/** Small glass ring used as a decoration in hero panels. */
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
