"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Panel } from "@/components/ui";
import { cn } from "@/lib/utils";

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

export function MockStarter({ spaceId, goalType, topics, defaultSubtype }: { spaceId: string; goalType: string; topics: { id: string; name: string }[]; defaultSubtype: string }) {
  const router = useRouter();
  const [subtype, setSubtype] = useState(defaultSubtype);
  const [count, setCount] = useState(10);
  const [feedbackMode, setFeedbackMode] = useState<"each" | "end">("each");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const subtypes =
    goalType === "interview"
      ? [
          { id: "technical", label: "Technical" },
          { id: "behavioral", label: "Behavioral" },
          { id: "system_design", label: "System design" },
          { id: "mixed", label: "Mixed" },
        ]
      : [
          { id: "oral_exam", label: "Oral exam" },
          { id: "technical", label: "Concept questions" },
        ];

  const start = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/prep/${spaceId}/mock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subtype, questionCount: count, feedbackMode, topicIds: selected.length ? selected : undefined }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBusy(false);
      return setError(body.error ?? "Couldn't start the session.");
    }
    router.push(`/prep/${spaceId}/mock/${body.sessionId}`);
  };

  const who = goalType === "exam" ? "examiner" : "interviewer";
  return (
    <Panel className="space-y-6">
      <div>
        <h2 className="text-xl font-bold">Start a mock {goalType === "exam" ? "exam" : "interview"}</h2>
        <p className="text-sm text-muted">
          The {who} asks one question at a time, follows up when an answer is thin, and scores you on accuracy, depth, clarity, structure and communication.
        </p>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-ink-soft">Type</legend>
        <div className="flex flex-wrap gap-2">
          {subtypes.map((s) => (
            <Chip key={s.id} on={subtype === s.id} onClick={() => setSubtype(s.id)}>{s.label}</Chip>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-6 sm:grid-cols-2">
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink-soft">Questions</legend>
          <div className="flex gap-2">
            {[3, 5, 10].map((n) => (
              <Chip key={n} on={count === n} onClick={() => setCount(n)}>{n}</Chip>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink-soft">Feedback</legend>
          <div className="flex flex-wrap gap-2">
            <Chip on={feedbackMode === "each"} onClick={() => setFeedbackMode("each")}>After each answer</Chip>
            <Chip on={feedbackMode === "end"} onClick={() => setFeedbackMode("end")}>At the end</Chip>
          </div>
        </fieldset>
      </div>
      {subtype !== "behavioral" && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink-soft">Focus (optional)</legend>
          <div className="flex flex-wrap gap-2">
            <Chip on={!selected.length} onClick={() => setSelected([])}>All topics</Chip>
            {topics.map((t) => (
              <Chip key={t.id} on={selected.includes(t.id)} onClick={() => setSelected(selected.includes(t.id) ? selected.filter((x) => x !== t.id) : [...selected, t.id])}>
                {t.name}
              </Chip>
            ))}
          </div>
        </fieldset>
      )}
      {error && <p role="alert" className="rounded-2xl bg-coral-soft px-4 py-3 text-sm font-medium text-coral">{error}</p>}
      <Button size="lg" onClick={start} loading={busy}>
        Start session
      </Button>
    </Panel>
  );
}
