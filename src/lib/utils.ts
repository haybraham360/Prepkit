import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function daysUntil(isoDate?: string | null): number | null {
  if (!isoDate) return null;
  const target = new Date(isoDate + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 864e5);
}

export function formatDate(d: Date | string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) {
  return new Date(d).toLocaleDateString("en-GB", opts);
}

export function pct(x: number | null | undefined) {
  return x === null || x === undefined ? "—" : `${Math.round(x * 100)}%`;
}

export const GOAL_LABEL = { interview: "Interview", exam: "Exam", general: "General study" } as const;

export const SPACE_COLORS: Record<string, { bg: string; fg: string; soft: string }> = {
  violet: { bg: "bg-violet", fg: "text-violet", soft: "bg-violet-soft" },
  coral: { bg: "bg-coral", fg: "text-coral", soft: "bg-coral-soft" },
  sky: { bg: "bg-sky", fg: "text-sky", soft: "bg-sky-soft" },
  mint: { bg: "bg-mint", fg: "text-mint", soft: "bg-mint-soft" },
  amber: { bg: "bg-amber", fg: "text-amber", soft: "bg-amber-soft" },
};

/** What to call someone: their name, the start of their email, or "You" for a browser-only space. */
export const displayName = (u: { name: string; email: string | null }) => u.name || u.email?.split("@")[0] || "You";
