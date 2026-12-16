import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The PrepKit mark: two study cards, the front one ticked off. Flashcards are the core object
 * of the product; the tick is "ready". Static gradient ids are fine to repeat: every instance
 * defines identical gradients.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <defs>
        <linearGradient id="pk-front" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#8b6dff" />
          <stop offset="100%" stopColor="#4fb3e6" />
        </linearGradient>
        <linearGradient id="pk-back" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffb3c1" />
          <stop offset="100%" stopColor="#f08a8a" />
        </linearGradient>
      </defs>
      {/* back card */}
      <rect x="9" y="7" width="34" height="42" rx="9" fill="url(#pk-back)" transform="rotate(-11 26 28)" />
      {/* front card */}
      <rect x="20" y="15" width="35" height="43" rx="9" fill="url(#pk-front)" transform="rotate(7 37 36)" />
      <rect x="20" y="15" width="35" height="43" rx="9" fill="none" stroke="#fff" strokeOpacity="0.35" strokeWidth="1.5" transform="rotate(7 37 36)" />
      {/* tick */}
      <path d="M29.5 37.5l5.5 5.5 11-12.5" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ small, className }: { small?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn("inline-flex items-center gap-2 font-bold tracking-tight text-ink", className)} aria-label="PrepKit home">
      <LogoMark className={small ? "size-7" : "size-9"} />
      <span className={small ? "text-base" : "text-xl"}>PrepKit</span>
    </Link>
  );
}
