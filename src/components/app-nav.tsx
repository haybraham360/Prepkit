"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Home, Layers, LogOut, Plus, Settings } from "lucide-react";
import { signOut } from "@/app/actions";
import { cn, displayName } from "@/lib/utils";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

const items = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/schedule", label: "Schedule", icon: CalendarDays },
  { href: "/review", label: "Review", icon: Layers },
  { href: "/settings", label: "Settings", icon: Settings },
];

const isActive = (path: string, href: string) => path === href || (href === "/dashboard" && path.startsWith("/prep/") && path !== "/prep/new");

export type NavUser = { name: string; email: string | null; image: string | null };

export function Sidebar({ user }: { user: NavUser }) {
  const path = usePathname();
  return (
    <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col p-4 lg:flex">
      <div className="flex h-full flex-col rounded-[32px] bg-panel p-5 shadow-soft">
        <Logo />
        <Link
          href="/prep/new"
          className="mt-8 flex h-12 items-center justify-center gap-2 rounded-full bg-violet font-semibold text-white shadow-[0_10px_24px_-10px_var(--violet)] transition hover:brightness-110"
        >
          <Plus className="size-5" aria-hidden /> New Prep Space
        </Link>
        <nav className="mt-6 space-y-1" aria-label="Main">
          {items.map((it) => {
            const active = isActive(path, it.href);
            return (
              <Link
                key={it.href}
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-2xl px-4 py-3 font-semibold transition",
                  active ? "bg-ink text-on-ink" : "text-ink-soft hover:bg-violet-soft",
                )}
              >
                <it.icon className="size-5" aria-hidden />
                {it.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto space-y-2">
          <ThemeToggle withLabel className="w-full" />
          <div className="flex items-center gap-3 rounded-2xl bg-panel-soft p-3">
            <Avatar name={displayName(user)} image={user.image} />
            <Link href="/settings" className="min-w-0 flex-1 hover:underline">
              <p className="truncate text-sm font-bold">{displayName(user)}</p>
              <p className="truncate text-xs text-muted">{user.email ?? "Private to this browser"}</p>
            </Link>
            {user.email && (
              <form action={signOut}>
                <button type="submit" aria-label="Sign out" title="Sign out" className="grid size-9 place-items-center rounded-full text-muted transition hover:bg-panel hover:text-ink">
                  <LogOut className="size-4" aria-hidden />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

export function BottomNav() {
  const path = usePathname();
  const [a, b, c, d] = items;
  const Item = ({ it }: { it: (typeof items)[number] }) => {
    const active = isActive(path, it.href);
    return (
      <Link
        href={it.href}
        aria-current={active ? "page" : undefined}
        className={cn("relative flex flex-1 flex-col items-center gap-1 pt-3 pb-2 text-xs font-semibold", active ? "text-ink" : "text-muted")}
      >
        {active && <span className="absolute top-0 h-1 w-8 rounded-b-full bg-ink" aria-hidden />}
        <it.icon className="size-5" aria-hidden />
        {it.label}
      </Link>
    );
  };
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),0.5rem)] lg:hidden">
      <div className="mx-auto flex max-w-lg items-end rounded-[28px] bg-panel px-2 shadow-[0_-8px_30px_-12px_rgba(27,18,64,0.25)] ring-1 ring-line">
        <Item it={a} />
        <Item it={b} />
        <div className="flex flex-1 justify-center">
          <Link
            href="/prep/new"
            aria-label="New Prep Space"
            className="-mt-7 mb-2 grid size-16 place-items-center rounded-full bg-violet text-white shadow-[0_12px_28px_-8px_var(--violet)] ring-[6px] ring-bg transition hover:brightness-110"
          >
            <Plus className="size-7" aria-hidden />
          </Link>
        </div>
        <Item it={c} />
        <Item it={d} />
      </div>
    </nav>
  );
}

export function Avatar({ name, image, className }: { name: string; image?: string | null; className?: string }) {
  if (image)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small remote avatar; no optimisation needed
      <img src={image} alt="" referrerPolicy="no-referrer" className={cn("size-10 shrink-0 rounded-full object-cover", className)} />
    );
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#c3b3ff] to-violet text-sm font-bold text-white",
        className,
      )}
      aria-hidden
    >
      {initials}
    </span>
  );
}
