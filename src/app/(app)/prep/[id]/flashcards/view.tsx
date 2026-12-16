"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { Badge, Button, Field, Input, LinkButton, Panel, Progress, Textarea } from "@/components/ui";
import { RichText } from "@/components/rich-text";
import { Sources } from "@/components/sources";
import { cn, formatDate } from "@/lib/utils";
import { Confetti } from "@/components/confetti";
import { CountUp } from "@/components/count-up";
import type { SourceInfo } from "@/lib/data/queries";

type Card = { id: string; front: string; back: string; type: string; topicId: string | null; isUserCreated: boolean; due: boolean; dueAt: string; isNew: boolean };
type ReviewCard = {
  id: string;
  type: string;
  front: string;
  back: string;
  topicName: string | null;
  isNew: boolean;
  intervals: Record<1 | 2 | 3 | 4, string>;
  sources: SourceInfo[];
  isGeneral: boolean;
};

const RATINGS = [
  { r: 1, label: "Again", cls: "bg-coral-soft text-coral hover:bg-coral hover:text-white" },
  { r: 2, label: "Hard", cls: "bg-amber-soft text-[#8a6207] dark:text-amber hover:bg-amber hover:text-ink" },
  { r: 3, label: "Good", cls: "bg-violet-soft text-violet hover:bg-violet hover:text-white" },
  { r: 4, label: "Easy", cls: "bg-mint-soft text-mint hover:bg-mint hover:text-white" },
] as const;

export function FlashcardsView({ spaceId, topics, cards, initialTopic }: { spaceId: string; topics: { id: string; name: string }[]; cards: Card[]; initialTopic: string | null }) {
  const [tab, setTab] = useState<"review" | "manage">("review");
  const [topic, setTopic] = useState<string | null>(initialTopic);
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full bg-panel p-1 shadow-soft" role="tablist">
          {(["review", "manage"] as const).map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn("rounded-full px-5 py-2 text-sm font-semibold", tab === t ? "bg-ink text-on-ink" : "text-muted hover:text-ink")}
            >
              {t === "review" ? "Review" : `All cards (${cards.length})`}
            </button>
          ))}
        </div>
        <select
          aria-label="Filter by topic"
          value={topic ?? ""}
          onChange={(e) => setTopic(e.target.value || null)}
          className="h-11 max-w-full rounded-full border border-line bg-panel px-4 text-sm font-semibold"
        >
          <option value="">All topics</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>
      {tab === "review" ? <Review key={topic ?? "all"} spaceId={spaceId} topic={topic} /> : <Manager spaceId={spaceId} topics={topics} cards={cards.filter((c) => !topic || c.topicId === topic)} topic={topic} />}
    </div>
  );
}

/** A position in this session's queue is "answered" once rated (1–4) or skipped (0). */
type Answer = 0 | 1 | 2 | 3 | 4;

function Review({ spaceId, topic }: { spaceId: string; topic: string | null }) {
  const [queue, setQueue] = useState<ReviewCard[] | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [cram, setCram] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The rated card slides out ("again"/skip to the left, known to the right) before the next one comes in.
  const [leaving, setLeaving] = useState<"left" | "right" | null>(null);

  const load = useCallback(
    async (all = false) => {
      setQueue(null);
      setError(null);
      const qs = new URLSearchParams();
      if (topic) qs.set("topics", topic);
      if (all) qs.set("all", "1");
      const res = await fetch(`/api/prep/${spaceId}/flashcards/due?${qs}`, { cache: "no-store" });
      if (!res.ok) return setError("Couldn't load your cards. Refresh to try again.");
      const body = await res.json();
      setQueue(body.cards);
      setAnswers([]);
      setPos(0);
      setFlipped(false);
      setCram(all);
    },
    [spaceId, topic],
  );
  useEffect(() => {
    load();
  }, [load]);

  const card = queue?.[pos];
  /** Positions before `frontier` have been answered; `pos < frontier` means looking back. */
  const frontier = answers.length;
  const lookingBack = pos < frontier;
  const answer = lookingBack ? answers[pos] : undefined;

  const go = useCallback(
    (to: number) => {
      if (!queue || leaving) return; // wait for the card that's sliding out
      const next = Math.max(0, Math.min(to, frontier));
      setPos(next);
      // cards you've already answered open on the answer side
      setFlipped(next < frontier);
    },
    [queue, frontier, leaving],
  );

  const record = useCallback(
    (a: Answer) => {
      if (!card || !queue || lookingBack || leaving) return;
      if (a > 0 && !cram) {
        fetch(`/api/flashcards/${card.id}/review`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating: a }) })
          .then((r) => {
            if (!r.ok) throw new Error();
          })
          .catch(() => setError("A rating didn't save. Check your connection."));
      }
      const advance = () => {
        // "Again" and "Skip" bring the card back at the end of this session.
        if (a === 1 || a === 0) setQueue([...queue, card]);
        setAnswers([...answers, a]);
        setPos(pos + 1);
        setFlipped(false);
        setLeaving(null);
      };
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return advance();
      setLeaving(a <= 1 ? "left" : "right");
      setTimeout(advance, 260);
    },
    [card, queue, lookingBack, leaving, cram, answers, pos],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (!card || e.metaKey || e.ctrlKey || e.altKey || target?.closest("input,textarea,select")) return;
      const onButton = !!target?.closest("button,a,summary");
      if (e.code === "Space" || e.key === "Enter") {
        if (onButton) return; // let the focused control handle its own activation
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (e.key === "ArrowLeft") {
        go(pos - 1);
      } else if (e.key === "ArrowRight") {
        if (lookingBack) go(pos + 1);
        else record(0);
      } else if (flipped && !lookingBack && ["1", "2", "3", "4"].includes(e.key)) {
        record(Number(e.key) as Answer);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, flipped, lookingBack, pos, go, record]);

  if (error && !queue) return <p className="text-coral">{error}</p>;
  if (!queue) return <div className="mx-auto h-96 max-w-2xl animate-pulse rounded-[32px] bg-panel" aria-label="Loading cards" />;

  const rated = answers.filter((a) => a > 0);
  if (!card) return <SessionDone spaceId={spaceId} rated={rated} cram={cram} onCram={() => load(true)} empty={queue.length === 0} />;

  // Progress counts distinct cards: "Again" and "Skip" re-queue a card but it's still one card.
  const total = new Set(queue.map((c) => c.id)).size;
  const finished = new Set(queue.slice(0, frontier).filter((_, i) => answers[i] >= 2).map((c) => c.id)).size;
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center gap-3 text-sm text-muted">
        <span className="font-semibold tabular-nums">
          {finished} of {total} done
        </span>
        <Progress value={(finished / total) * 100} className="flex-1" />
        {cram && <Badge tone="amber">Cram mode</Badge>}
      </div>

      <div key={pos} className={cn("flip", leaving === "left" ? "card-out-left" : leaving === "right" ? "card-out-right" : "card-in")}>
        <div className={cn("flip-inner relative min-h-[260px] sm:min-h-[340px]", flipped && "is-flipped")}>
          <button
            type="button"
            onClick={() => setFlipped(true)}
            aria-label="Flip card"
            className="flip-face absolute inset-0 flex flex-col rounded-[32px] bg-panel p-6 text-left shadow-soft ring-1 ring-line transition hover:ring-violet/40 sm:p-8"
            aria-hidden={flipped}
            tabIndex={flipped ? -1 : 0}
          >
            <CardMeta card={card} />
            <div className="flex flex-1 items-center py-6">
              <RichText text={card.type === "term" ? `**${card.front}**` : card.front} className="w-full text-xl leading-relaxed sm:text-2xl" />
            </div>
            <span className="text-center text-sm text-muted">Think of the answer, then tap to check</span>
          </button>
          <div
            className="flip-face flip-back absolute inset-0 flex flex-col overflow-y-auto rounded-[32px] bg-ink p-6 text-on-ink shadow-soft sm:p-8"
            aria-hidden={!flipped}
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest("a,button,summary,details")) setFlipped(false);
            }}
          >
            <CardMeta card={card} dark />
            <div className="flex flex-1 flex-col justify-center gap-3 py-6">
              <p className="line-clamp-2 text-sm text-on-ink/60">{card.front.replace(/[*`#]/g, "")}</p>
              <RichText text={card.back} className="w-full text-lg leading-relaxed sm:text-xl [&_pre]:border-white/10 [&_pre]:bg-white/10" />
            </div>
            <div className="[&_summary]:bg-white/10 [&_summary]:text-on-ink/80">
              <Sources sources={card.sources} general={card.isGeneral} />
            </div>
          </div>
        </div>
      </div>

      <div className="mt-5 min-h-[76px]">
        {lookingBack ? (
          <p className="rounded-[20px] bg-panel px-5 py-4 text-center text-sm text-ink-soft shadow-soft" aria-live="polite">
            {answer === 0 ? "You skipped this card. It comes back at the end." : <>You rated this <strong>{RATINGS[answer! - 1].label}</strong>.</>}
          </p>
        ) : flipped ? (
          <div>
            <p className="mb-2 text-center text-sm font-semibold text-ink-soft">How well did you know it?</p>
            <div className="grid grid-cols-4 gap-2">
              {RATINGS.map(({ r, label, cls }) => (
                <button key={r} type="button" onClick={() => record(r)} className={cn("press appear flex flex-col items-center rounded-[20px] py-3 font-bold", cls)} style={{ animationDelay: `${(r - 1) * 50}ms` }}>
                  {label}
                  <span className="text-xs font-medium opacity-80">{cram ? `key ${r}` : card.intervals[r]}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <Button size="lg" className="w-full" onClick={() => setFlipped(true)}>
            Show answer
          </Button>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <Button variant="ghost" onClick={() => go(pos - 1)} disabled={pos === 0 || !!leaving}>
          <ChevronLeft className="size-4" aria-hidden /> Previous
        </Button>
        <p className="hidden text-xs text-muted sm:block">Space flips · 1–4 rates · ← → move</p>
        {lookingBack ? (
          <Button variant="ghost" onClick={() => go(pos + 1)} disabled={!!leaving}>
            Next <ChevronRight className="size-4" aria-hidden />
          </Button>
        ) : (
          <Button variant="ghost" onClick={() => record(0)} disabled={!!leaving}>
            Skip <ChevronRight className="size-4" aria-hidden />
          </Button>
        )}
      </div>
      {error && <p className="mt-2 text-center text-sm text-coral">{error}</p>}
    </div>
  );
}

function SessionDone({ spaceId, rated, cram, onCram, empty }: { spaceId: string; rated: Answer[]; cram: boolean; onCram: () => void; empty: boolean }) {
  const counts = [1, 2, 3, 4].map((r) => rated.filter((a) => a === r).length);
  const nothing = rated.length === 0;
  return (
    <Panel className="appear relative mx-auto max-w-2xl py-10 text-center">
      {!nothing && !empty && <Confetti />}
      <div className="pop mx-auto grid size-16 place-items-center rounded-full bg-mint-soft text-mint">
        <Check className="size-8" aria-hidden />
      </div>
      <h2 className="mt-4 text-2xl font-bold">{empty ? "Nothing due right now" : nothing ? "No cards rated" : "Session complete"}</h2>
      <p className="mx-auto mt-1 max-w-md text-muted">
        {empty
          ? "You're up to date with your review schedule. Come back later, or go through every card now."
          : nothing
            ? "You skipped every card. Go through them again when you're ready."
            : `You rated ${rated.length} card${rated.length === 1 ? "" : "s"}.${cram ? " Cram mode doesn't change your review schedule." : " PrepKit will bring each one back at the right time."}`}
      </p>
      {!nothing && (
        <div className="mx-auto mt-6 grid max-w-sm grid-cols-4 gap-2">
          {RATINGS.map(({ r, label }, i) => (
            <div key={r} className="rounded-2xl bg-panel-soft py-2">
              <CountUp value={counts[i]} className="block text-xl font-bold tabular-nums" />
              <p className="text-xs text-muted">{label}</p>
            </div>
          ))}
        </div>
      )}
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        <Button variant="outline" onClick={onCram}>
          <RotateCcw className="size-4" aria-hidden /> Go through all cards
        </Button>
        <LinkButton href={`/prep/${spaceId}/quiz`} variant="soft">
          Take a quiz
        </LinkButton>
        <LinkButton href={`/prep/${spaceId}`} variant="ghost">
          Back to overview
        </LinkButton>
      </div>
    </Panel>
  );
}

function CardMeta({ card, dark }: { card: ReviewCard; dark?: boolean }) {
  const label = { qa: "Question", term: "Term", cloze: "Fill the gap", code: "Code" }[card.type] ?? "Card";
  return (
    <div className={cn("flex items-center justify-between gap-2 text-sm", dark ? "text-on-ink/70" : "text-muted")}>
      <span className="truncate font-semibold">{card.topicName ?? "Your cards"}</span>
      <span className="flex gap-1.5">
        {card.isNew && <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold", dark ? "bg-white/15" : "bg-sky-soft text-sky")}>New</span>}
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-bold", dark ? "bg-white/15" : "bg-violet-soft text-violet")}>{label}</span>
      </span>
    </div>
  );
}

function Manager({ spaceId, topics, cards, topic }: { spaceId: string; topics: { id: string; name: string }[]; cards: Card[]; topic: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ front: "", back: "" });
  const [adding, setAdding] = useState(false);
  const [newCard, setNewCard] = useState({ front: "", back: "", topicId: topic ?? "" });
  const [busy, setBusy] = useState(false);
  const topicName = useMemo(() => new Map(topics.map((t) => [t.id, t.name])), [topics]);

  const save = async (id: string) => {
    setBusy(true);
    await fetch(`/api/flashcards/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
    setBusy(false);
    setEditing(null);
    router.refresh();
  };
  const del = async (id: string) => {
    if (!confirm("Delete this card?")) return;
    await fetch(`/api/flashcards/${id}`, { method: "DELETE" });
    router.refresh();
  };
  const create = async () => {
    setBusy(true);
    const res = await fetch(`/api/prep/${spaceId}/flashcards`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ front: newCard.front, back: newCard.back, topicId: newCard.topicId || null }),
    });
    setBusy(false);
    if (res.ok) {
      setNewCard({ front: "", back: "", topicId: newCard.topicId });
      setAdding(false);
      router.refresh();
    }
  };

  return (
    <div className="space-y-3">
      {adding ? (
        <Panel className="space-y-3">
          <Field label="Front" htmlFor="nf">
            <Textarea id="nf" rows={2} value={newCard.front} onChange={(e) => setNewCard({ ...newCard, front: e.target.value })} placeholder="Question or term" />
          </Field>
          <Field label="Back" htmlFor="nb">
            <Textarea id="nb" rows={3} value={newCard.back} onChange={(e) => setNewCard({ ...newCard, back: e.target.value })} placeholder="Answer" />
          </Field>
          <select
            aria-label="Topic"
            value={newCard.topicId}
            onChange={(e) => setNewCard({ ...newCard, topicId: e.target.value })}
            className="h-11 w-full rounded-2xl border border-line bg-panel px-4 text-sm"
          >
            <option value="">No topic</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
            <Button onClick={create} loading={busy} disabled={!newCard.front.trim() || !newCard.back.trim()}>Add card</Button>
          </div>
        </Panel>
      ) : (
        <Button variant="soft" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden /> Add your own card
        </Button>
      )}
      <ul className="grid gap-3 md:grid-cols-2">
        {cards.map((c) => (
          <li key={c.id} className="rounded-[22px] bg-panel p-4 shadow-soft">
            {editing === c.id ? (
              <div className="space-y-2">
                <Input value={draft.front} onChange={(e) => setDraft({ ...draft, front: e.target.value })} aria-label="Front" />
                <Textarea rows={3} value={draft.back} onChange={(e) => setDraft({ ...draft, back: e.target.value })} aria-label="Back" />
                <div className="flex justify-end gap-1">
                  <button onClick={() => setEditing(null)} className="grid size-9 place-items-center rounded-full hover:bg-panel-soft" aria-label="Cancel">
                    <X className="size-4" />
                  </button>
                  <button onClick={() => save(c.id)} disabled={busy} className="grid size-9 place-items-center rounded-full bg-ink text-on-ink" aria-label="Save">
                    <Check className="size-4" />
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start gap-2">
                  <p className="line-clamp-3 flex-1 font-semibold">{c.front.replace(/```[\w-]*\n?/g, "")}</p>
                  <button onClick={() => (setEditing(c.id), setDraft({ front: c.front, back: c.back }))} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-panel-soft hover:text-ink" aria-label="Edit card">
                    <Pencil className="size-4" />
                  </button>
                  <button onClick={() => del(c.id)} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-coral-soft hover:text-coral" aria-label="Delete card">
                    <Trash2 className="size-4" />
                  </button>
                </div>
                <p className="mt-1 line-clamp-3 text-sm text-muted">{c.back}</p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  {c.topicId && <Badge tone="plain">{topicName.get(c.topicId)}</Badge>}
                  {c.isUserCreated && <Badge tone="sky">Yours</Badge>}
                  <Badge tone={c.due ? "amber" : "plain"}>{c.isNew ? "New" : c.due ? "Due now" : `Due ${formatDate(c.dueAt)}`}</Badge>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
