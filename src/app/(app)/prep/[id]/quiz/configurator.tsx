"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Panel } from "@/components/ui";
import { cn } from "@/lib/utils";

const TYPES = [
  { id: "mcq", label: "Multiple choice" },
  { id: "true_false", label: "True / false" },
  { id: "short_answer", label: "Short answer" },
  { id: "fill_blank", label: "Fill the gap" },
];

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn("rounded-full border px-4 py-2 text-sm font-semibold transition", on ? "border-ink bg-ink text-on-ink" : "border-line bg-panel text-ink-soft hover:border-violet/50")}
    >
      {children}
    </button>
  );
}

export function QuizConfigurator({ spaceId, topics, initialTopic, defaultTypes }: { spaceId: string; topics: { id: string; name: string }[]; initialTopic: string | null; defaultTypes: string[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(initialTopic && topics.some((t) => t.id === initialTopic) ? [initialTopic] : []);
  const [count, setCount] = useState(10);
  const [difficulty, setDifficulty] = useState("mixed");
  const [types, setTypes] = useState<string[]>(defaultTypes);
  const [timed, setTimed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (arr: string[], v: string) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const start = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/prep/${spaceId}/quiz`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topicIds: selected, count, difficulty, types, timeLimitMinutes: timed }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      return setError(body.error ?? "Couldn't create the quiz.");
    }
    router.push(`/prep/${spaceId}/quiz/${body.quizId}`);
  };

  return (
    <Panel className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">New quiz</h2>
        <p className="text-sm text-muted">Pick what to cover. Answers are checked instantly with an explanation.</p>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink-soft">Topics</legend>
        <div className="flex flex-wrap gap-2">
          <Chip on={selected.length === 0} onClick={() => setSelected([])}>All topics</Chip>
          {topics.map((t) => (
            <Chip key={t.id} on={selected.includes(t.id)} onClick={() => setSelected(toggle(selected, t.id))}>
              {t.name}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink-soft">Question types</legend>
        <div className="flex flex-wrap gap-2">
          {TYPES.map((t) => (
            <Chip key={t.id} on={types.includes(t.id)} onClick={() => setTypes(types.includes(t.id) && types.length === 1 ? types : toggle(types, t.id))}>
              {t.label}
            </Chip>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-6 sm:grid-cols-3">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink-soft">Questions</legend>
          <div className="flex flex-wrap gap-2">
            {[5, 10, 20].map((n) => (
              <Chip key={n} on={count === n} onClick={() => setCount(n)}>{n}</Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink-soft">Difficulty</legend>
          <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="h-10 w-full rounded-full border border-line bg-panel px-4 text-sm font-semibold">
            <option value="mixed">Mixed</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink-soft">Timer</legend>
          <select value={timed ?? ""} onChange={(e) => setTimed(e.target.value ? Number(e.target.value) : null)} className="h-10 w-full rounded-full border border-line bg-panel px-4 text-sm font-semibold">
            <option value="">Untimed</option>
            <option value="5">5 minutes</option>
            <option value="10">10 minutes</option>
            <option value="20">20 minutes</option>
            <option value="45">45 minutes</option>
          </select>
        </fieldset>
      </div>
      {error && (
        <p role="alert" className="rounded-2xl bg-coral-soft px-4 py-3 text-sm font-medium text-coral">
          {error}
        </p>
      )}
      <Button size="lg" className="w-full sm:w-auto" onClick={start} loading={busy}>
        {busy ? "Writing your questions…" : "Start quiz"}
      </Button>
    </Panel>
  );
}
