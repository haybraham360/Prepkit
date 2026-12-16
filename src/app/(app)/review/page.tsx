import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, Layers } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { loadUserSpaces } from "@/lib/data/overview";
import { EmptyState, LinkButton, PageTitle } from "@/components/ui";

export const metadata: Metadata = { title: "Review" };

export default async function ReviewPage() {
  const user = await requireUser();
  const { rows } = await loadUserSpaces(user.id);
  const withCards = rows.filter((r) => r.cardCount > 0);
  const total = rows.reduce((n, r) => n + r.due, 0);
  return (
    <>
      <PageTitle title="Review" sub={total ? `${total} flashcards are due across your Prep Spaces.` : "You're all caught up. New reviews appear as cards come due."} />
      {withCards.length ? (
        <ul className="grid gap-3 sm:grid-cols-2">
          {withCards.map((r) => (
            <li key={r.space.id}>
              <Link href={`/prep/${r.space.id}/flashcards`} className="flex items-center gap-4 rounded-[24px] bg-panel p-5 shadow-soft transition hover:-translate-y-0.5">
                <span className="grid size-12 place-items-center rounded-full bg-amber-soft text-lg font-bold text-[#b9850f] dark:text-amber">{r.due}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{r.space.title}</p>
                  <p className="text-sm text-muted">
                    {r.due ? `${r.due} due now` : "Nothing due"} · {r.cardCount} cards
                  </p>
                </div>
                <ArrowUpRight className="size-5 text-muted" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<Layers className="size-6" />}
          title="No flashcards yet"
          body="Flashcards are generated when you build a Prep Space's study kit."
          action={<LinkButton href="/prep/new">Create a Prep Space</LinkButton>}
        />
      )}
    </>
  );
}
