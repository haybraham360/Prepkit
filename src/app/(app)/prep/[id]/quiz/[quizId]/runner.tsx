"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleDashed, Timer, XCircle } from "lucide-react";
import { Badge, Button, LinkButton, Panel, Progress, Textarea, Input } from "@/components/ui";
import { RichText } from "@/components/rich-text";
import { Sources } from "@/components/sources";
import type { AttemptFeedback } from "@/lib/db/schema";
import type { SourceInfo } from "@/lib/data/queries";
import { cn } from "@/lib/utils";
import { Confetti } from "@/components/confetti";
import { CountUp } from "@/components/count-up";

export type RunnerQuestion = {
  id: string;
  type: "mcq" | "true_false" | "short_answer" | "fill_blank";
  prompt: string;
  options: string[] | null;
  marks: number;
  result: null | {
    answer: string;
    score: number;
    feedback: AttemptFeedback;
    correctAnswer: string;
    explanation: string;
    modelAnswer: string;
    sources: SourceInfo[];
  };
};

const TYPE_LABEL = { mcq: "Multiple choice", true_false: "True or false", short_answer: "Short answer", fill_blank: "Fill the gap" };

export function QuizRunner({ spaceId, title, questions: initial, timeLimitMinutes, startedAt }: { spaceId: string; title: string; questions: RunnerQuestion[]; timeLimitMinutes: number | null; startedAt: string }) {
  const router = useRouter();
  const [questions, setQuestions] = useState(initial);
  const firstOpen = initial.findIndex((q) => !q.result);
  const [index, setIndex] = useState(firstOpen === -1 ? initial.length : firstOpen);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timeUp, setTimeUp] = useState(false);
  const deadline = timeLimitMinutes ? new Date(startedAt).getTime() + timeLimitMinutes * 60000 : null;
  const [now, setNow] = useState(() => Date.now());

  const finished = index >= questions.length;

  useEffect(() => {
    if (!deadline || finished) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deadline, finished]);

  const submit = async (qIndex: number, value: string) => {
    const q = questions[qIndex];
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/questions/${q.id}/attempt`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answer: value }) });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(body.error ?? "Couldn't check your answer.");
      return false;
    }
    setQuestions((qs) => qs.map((x, i) => (i === qIndex ? { ...x, result: { answer: value, ...body } } : x)));
    return true;
  };

  // Time's up: submit whatever is left as blank and show results.
  useEffect(() => {
    if (!deadline || finished || timeUp || now < deadline) return;
    setTimeUp(true);
    (async () => {
      for (let i = 0; i < questions.length; i++) if (!questions[i].result) await submit(i, i === index ? answer : "");
      setIndex(questions.length);
      router.refresh();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, deadline]);

  const q = questions[index];
  const remaining = deadline ? Math.max(0, deadline - now) : null;

  if (finished) return <Results spaceId={spaceId} title={title} questions={questions} timeUp={timeUp} />;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center gap-3">
        <span className="text-sm font-semibold text-muted">
          Question {index + 1} of {questions.length}
        </span>
        <Progress value={(index / questions.length) * 100} className="flex-1" tone="sky" />
        {remaining !== null && (
          <span className={cn("inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-bold tabular-nums", remaining < 60000 ? "bg-coral-soft text-coral" : "bg-panel text-ink")} aria-live="off">
            <Timer className="size-4" aria-hidden /> {Math.floor(remaining / 60000)}:{String(Math.floor((remaining % 60000) / 1000)).padStart(2, "0")}
          </span>
        )}
      </div>
      <Panel key={index} className="card-in p-6 sm:p-8">
        <div className="flex items-center gap-2">
          <Badge tone="sky">{TYPE_LABEL[q.type]}</Badge>
          <Badge tone="plain">
            {q.marks} mark{q.marks === 1 ? "" : "s"}
          </Badge>
        </div>
        <RichText text={q.prompt} className="mt-4 text-xl font-semibold leading-snug" />

        {!q.result ? (
          <form
            className="mt-6"
            onSubmit={async (e) => {
              e.preventDefault();
              await submit(index, answer);
            }}
          >
            {q.options ? (
              <div className="grid gap-2" role="radiogroup" aria-label="Answer options">
                {q.options.map((o, i) => (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={answer === o}
                    key={o}
                    onClick={() => setAnswer(o)}
                    style={{ animationDelay: `${120 + i * 60}ms` }}
                    className={cn(
                      "press appear flex items-center gap-3 rounded-[20px] border-2 p-4 text-left",
                      answer === o ? "border-violet bg-violet-soft" : "border-line hover:border-violet/40",
                    )}
                  >
                    <span className={cn("grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold", answer === o ? "bg-violet text-white" : "bg-panel-soft text-muted")}>
                      {String.fromCharCode(65 + i)}
                    </span>
                    <span className="leading-snug">{o}</span>
                  </button>
                ))}
              </div>
            ) : q.type === "fill_blank" ? (
              <Input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="The missing word(s)" autoFocus aria-label="Your answer" />
            ) : (
              <Textarea rows={5} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Write your answer in your own words…" autoFocus aria-label="Your answer" />
            )}
            {error && <p className="mt-3 text-sm font-medium text-coral">{error}</p>}
            <div className="mt-5 flex justify-between gap-2">
              <Button type="button" variant="ghost" onClick={() => submit(index, "")} disabled={busy}>
                Skip
              </Button>
              <Button type="submit" loading={busy} disabled={!answer.trim()}>
                {q.type === "short_answer" ? (busy ? "Grading…" : "Submit answer") : "Check"}
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-6">
            <Feedback q={q} live />
            <div className="mt-5 flex justify-end">
              <Button
                onClick={() => {
                  setAnswer("");
                  setIndex(index + 1);
                  if (index + 1 >= questions.length) router.refresh();
                }}
                autoFocus
              >
                {index + 1 >= questions.length ? "See results" : "Next question"}
              </Button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}

function Feedback({ q, live = false }: { q: RunnerQuestion; live?: boolean }) {
  const r = q.result!;
  const v = r.feedback.verdict;
  const Icon = v === "correct" ? CheckCircle2 : v === "partial" ? CircleDashed : XCircle;
  return (
    <div className="space-y-4" aria-live="polite">
      <div className={cn("flex items-start gap-3 rounded-[20px] p-4", live && (v === "correct" ? "pop" : v === "incorrect" ? "shake" : "appear"), v === "correct" ? "bg-mint-soft" : v === "partial" ? "bg-amber-soft" : "bg-coral-soft")}>
        <Icon className={cn("mt-0.5 size-5 shrink-0", v === "correct" ? "text-mint" : v === "partial" ? "text-[#b9850f]" : "text-coral")} aria-hidden />
        <div className="min-w-0">
          <p className="font-bold">
            {v === "correct" ? "Correct" : v === "partial" ? "Partly right" : r.answer ? "Not quite" : "Skipped"}
            <span className="ml-2 text-sm font-semibold text-muted">
              {Math.round(r.score * q.marks * 10) / 10} / {q.marks}
            </span>
          </p>
          <p className="mt-0.5 text-sm text-ink-soft">{r.feedback.explanation}</p>
        </div>
      </div>
      {r.answer && q.type !== "mcq" && q.type !== "true_false" && (
        <p className="text-sm">
          <span className="font-semibold text-muted">Your answer: </span>
          {r.answer}
        </p>
      )}
      {r.feedback.criteria && r.feedback.criteria.length > 0 && (
        <ul className="space-y-1 text-sm">
          {r.feedback.criteria.map((c, i) => (
            <li key={i} className="flex gap-2">
              <span className="w-12 shrink-0 font-bold tabular-nums">{c.awarded}/{c.max}</span>
              <span className="text-ink-soft">
                {c.criterion}
                {c.reason ? <span className="text-muted"> — {c.reason}</span> : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {r.feedback.missing && r.feedback.missing.length > 0 && (
        <p className="text-sm text-ink-soft">
          <span className="font-semibold">Missing: </span>
          {r.feedback.missing.join(", ")}
        </p>
      )}
      <div className="rounded-[20px] bg-panel-soft p-4">
        <p className="text-sm font-bold">{q.type === "short_answer" ? "Model answer" : "Answer"}</p>
        <RichText text={q.type === "short_answer" ? r.modelAnswer : `**${r.correctAnswer}** — ${r.explanation}`} className="mt-1 text-sm text-ink-soft" />
        <div className="mt-2">
          <Sources sources={r.sources} />
        </div>
      </div>
    </div>
  );
}

function Results({ spaceId, title, questions, timeUp }: { spaceId: string; title: string; questions: RunnerQuestion[]; timeUp: boolean }) {
  const { got, total } = useMemo(
    () => questions.reduce((acc, q) => ({ got: acc.got + (q.result?.score ?? 0) * q.marks, total: acc.total + q.marks }), { got: 0, total: 0 }),
    [questions],
  );
  const score = total ? got / total : 0;
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Panel className="appear relative text-center">
        {score >= 0.6 && <Confetti />}
        {timeUp && <Badge tone="coral">Time&apos;s up</Badge>}
        <p className="mt-2 text-sm font-semibold text-muted">{title}</p>
        <p className="pop mt-2 text-6xl font-bold tracking-tight">
          <CountUp value={Math.round(score * 100)} className="tabular-nums" />%
        </p>
        <p className="mt-1 text-muted">
          {Math.round(got * 10) / 10} of {total} marks · {score >= 0.8 ? "Excellent work." : score >= 0.6 ? "Good — review the misses below." : "Keep going: review the misses, then drill the flashcards."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <LinkButton href={`/prep/${spaceId}/quiz`}>New quiz</LinkButton>
          <LinkButton href={`/prep/${spaceId}/flashcards`} variant="outline">Review flashcards</LinkButton>
        </div>
      </Panel>
      <ul className="stagger space-y-2">
        {questions.map((q, i) => {
          const v = q.result?.feedback.verdict ?? "incorrect";
          return (
            <li key={q.id} className="rounded-[22px] bg-panel shadow-soft">
              <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpen(open === q.id ? null : q.id)} aria-expanded={open === q.id}>
                <span className={cn("size-3 shrink-0 rounded-full", v === "correct" ? "bg-mint" : v === "partial" ? "bg-amber" : "bg-coral")} aria-label={v} />
                <span className="text-sm font-bold text-muted">{i + 1}</span>
                <span className="line-clamp-2 flex-1 text-sm font-semibold">{q.prompt.replace(/```[\s\S]*?```/g, "[code]")}</span>
              </button>
              {open === q.id && q.result && (
                <div className="border-t border-line p-4">
                  <Feedback q={q} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-center text-sm">
        <Link href={`/prep/${spaceId}`} className="font-semibold text-violet hover:underline">
          Back to overview
        </Link>
      </p>
    </div>
  );
}
