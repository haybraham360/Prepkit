"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export function SpaceTabs({ id, mockLabel }: { id: string; mockLabel: string }) {
  const path = usePathname();
  const base = `/prep/${id}`;
  const tabs = [
    { href: base, label: "Overview" },
    { href: `${base}/learn`, label: "Learn" },
    { href: `${base}/flashcards`, label: "Flashcards" },
    { href: `${base}/quiz`, label: "Quiz" },
    { href: `${base}/mock`, label: mockLabel },
    { href: `${base}/material`, label: "Material" },
  ];
  return (
    <nav aria-label="Prep Space sections" className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-2">
        {tabs.map((t) => {
          const active = t.href === base ? path === base : path.startsWith(t.href);
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "block rounded-full px-4 py-2.5 text-sm font-semibold transition",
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
