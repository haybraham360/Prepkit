"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function SpaceTabs({ id, mockLabel }: { id: string; mockLabel: string }) {
  const path = usePathname();
  const base = `/prep/${id}`;
  const navRef = useRef<HTMLElement>(null);
  // On narrow screens the tab row scrolls sideways: keep the current section's tab in view.
  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    const target = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
    nav.scrollTo({ left: target, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [path]);
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/learn`, label: "Learn" },
    { href: `${base}/flashcards`, label: "Flashcards" },
    { href: `${base}/quiz`, label: "Quiz" },
    { href: `${base}/mock`, label: mockLabel },
    { href: `${base}/material`, label: "Material" },
  ];
  return (
    <nav ref={navRef} aria-label="Prep Space sections" className="relative -mx-4 mb-6 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-2">
        {tabs.map((t) => {
          const active = t.href === base ? path === base : path.startsWith(t.href);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "press block rounded-full px-4 py-2.5 text-sm font-semibold",
                  active ? "bg-ink text-on-ink" : "bg-panel text-ink-soft shadow-soft hover:bg-violet-soft",
                )}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
