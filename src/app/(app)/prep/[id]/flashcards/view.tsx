"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Pencil, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { Badge, Button, Field, Input, Panel, Progress, Textarea } from "@/components/ui";
import { RichText } from "@/components/rich-text";
import { Sources } from "@/components/sources";
import { cn, formatDate } from "@/lib/utils";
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

function Review({ spaceId, topic }: { spaceId: string; topic: string | null }) {
  const [queue, setQueue] = useState<ReviewCard[] | null>(null);
  const [cram, setCram] = useState(false);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState({ total: 0, again: 0 });
  const [error, setError] = useState<string | null>(null);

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
      setIndex(0);
      setFlipped(false);
      setDone({ total: 0, again: 0 });
      setCram(all);
    },
    [spaceId, topic],
  );
  useEffect(() => {
    load();
  }, [load]);

  const card = queue?.[index];

  const rate = useCallback(
    async (rating: number) => {
      if (!card || !queue) return;
      if (!cram) {
        fetch(`/api/flashcards/${card.id}/review`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating }) }).catch(() =>
          setError("A rating didn't save. Check your connection."),
        );
      }
      // "Again" puts the card back at the end of this session's queue.
      if (rating === 1) setQueue([...queue, card]);
      setDone((d) => ({ total: d.total + 1, again: d.again + (rating === 1 ? 1 : 0) }));
      setFlipped(false);
      setIndex((i) => i + 1);
    },
    [card, queue, cram],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!card || (e.target as HTMLElement)?.closest("input,textarea,select")) return;
      if (e.code === "Space" || e.key === "Enter") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        rate(Number(e.key));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, flipped, rate]);

  if (error && !queue) return <p className="text-coral">{error}</p>;
  if (!queue) return <div className="h-80 animate-pulse rounded-[32px] bg-panel" aria-label="Loading cards" />;

  if (!card) {
    const nothing = done.total === 0;
    return (
      <Panel className="py-12 text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-mint-soft text-mint">
          <Check className="size-8" aria-hidden />
        </div>
        <h2 className="mt-4 text-2xl font-bold">{nothing ? "Nothing due right now" : "Session complete"}</h2>
        <p className="mt-1 text-muted">
          {nothing
            ? "Your spaced-repetition schedule says you're up to date. Come back later, or cram everything now."
            : `You reviewed ${done.total} card${done.total === 1 ? "" : "s"}${done.again ? `, and repeated ${done.again}` : ""}.${cram ? " Cram mode doesn't change your schedule." : ""}`}
        </p>
        <Button variant="outline" className="mt-6" onClick={() => load(true)}>
          <RotateCcw className="size-4" aria-hidden /> Cram all cards
        </Button>
      </Panel>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-3 flex items-center gap-3 text-sm text-muted">
        <span className="font-semibold">
          {Math.min(index + 1, queue.length)} / {queue.length}
        </span>
        <Progress value={(index / queue.length) * 100} className="flex-1" />
        {cram && <Badge tone="amber">Cram mode</Badge>}
      </div>
      <div className="flip">
        <div className={cn("flip-inner relative min-h-[320px]", flipped && "is-flipped")}>
          <button
            type="button"
            onClick={() => setFlipped(true)}
            aria-label="Show answer"
            className="flip-face absolute inset-0 flex flex-col rounded-[32px] bg-panel p-6 text-left shadow-soft sm:p-8"
            aria-hidden={flipped}
            tabIndex={flipped ? -1 : 0}
          >
            <CardMeta card={card} />
            <div className="flex flex-1 items-center py-6">
              <RichText text={card.type === "term" ? `**${card.front}**` : card.front} className="w-full text-xl leading-relaxed sm:text-2xl" />
            </div>
            <span className="text-center text-sm text-muted">Tap or press Space to reveal</span>
          </button>
          <div className="flip-face flip-back absolute inset-0 flex flex-col overflow-y-auto rounded-[32px] bg-ink p-6 text-on-ink shadow-soft sm:p-8" aria-hidden={!flipped}>
            <CardMeta card={card} dark />
            <div className="flex flex-1 items-center py-6">
              <RichText text={card.back} className="w-full text-lg leading-relaxed sm:text-xl [&_pre]:bg-white/10 [&_pre]:border-white/10" />
            </div>
            <div className="[&_summary]:bg-white/10 [&_summary]:text-on-ink/80">
              <Sources sources={card.sources} general={card.isGeneral} />
            </div>
          </div>
        </div>
      </div>
      <div className="mt-5 grid grid-cols-4 gap-2" aria-hidden={!flipped}>
        {RATINGS.map(({ r, label, cls }) => (
          <button
            key={r}
            type="button"
            disabled={!flipped}
            onClick={() => rate(r)}
            className={cn("flex flex-col items-center rounded-[20px] py-3 font-bold transition disabled:opacity-30", cls)}
          >
            {label}
            <span className="text-xs font-medium opacity-80">
              {cram ? `key ${r}` : card.intervals[r]}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-xs text-muted">Keyboard: Space to flip, 1–4 to rate</p>
      {error && <p className="mt-2 text-center text-sm text-coral">{error}</p>}
    </div>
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
