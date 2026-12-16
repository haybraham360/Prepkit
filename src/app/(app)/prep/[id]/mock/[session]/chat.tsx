"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Flag, Send, Sparkles } from "lucide-react";
import { Badge, Button, LinkButton, Panel, Progress, Textarea } from "@/components/ui";
import { RichText } from "@/components/rich-text";
import { LogoMark } from "@/components/logo";
import type { MockConfig, MockFeedback, MockMessageMeta, MockReport } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

type Msg = { id: string; role: "interviewer" | "candidate" | "system"; content: string; meta: MockMessageMeta };

export function MockChat({
  spaceId,
  sessionId,
  exam,
  config,
  status: initialStatus,
  report: initialReport,
  initialMessages,
  candidateName,
}: {
  spaceId: string;
  sessionId: string;
  exam: boolean;
  config: MockConfig;
  status: "active" | "completed";
  report: MockReport | null;
  initialMessages: Msg[];
  candidateName: string;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [streaming, setStreaming] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(initialStatus);
  const [report, setReport] = useState<MockReport | null>(initialReport);
  const [ending, setEnding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const opened = useRef(false);
  const bottom = useRef<HTMLDivElement>(null);

  const lastInterviewer = [...messages].reverse().find((m) => m.role === "interviewer");
  const qIndex = lastInterviewer?.meta.questionIndex ?? 1;
  const who = exam ? "Examiner" : "Interviewer";
  const showFeedbackInline = config.feedbackMode === "each" || status === "completed";
  // A question can hold several answers (main + follow-up); only the last one's grade is final.
  const finalAnswerIds = new Set(
    [...new Map(messages.filter((m) => m.role === "candidate").map((m) => [m.meta.questionIndex ?? 0, m.id])).values()],
  );

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, streaming, report]);

  const end = async () => {
    setEnding(true);
    const res = await fetch(`/api/mock/${sessionId}/end`, { method: "POST" });
    const body = await res.json().catch(() => ({}));
    setEnding(false);
    if (!res.ok) return setError(body.error ?? "Couldn't build your report. Try again.");
    setReport(body.report);
    setStatus("completed");
    router.refresh();
  };

  const send = async (content: string | null) => {
    setBusy(true);
    setError(null);
    const tempId = `tmp-${Date.now()}`;
    if (content) setMessages((m) => [...m, { id: tempId, role: "candidate", content, meta: { questionIndex: qIndex } }]);
    setStreaming("");
    let finished = false;
    try {
      const res = await fetch(`/api/mock/${sessionId}/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "The session couldn't continue.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let text = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "candidate") setMessages((m) => m.map((x) => (x.id === tempId ? { ...x, id: ev.id } : x)));
          else if (ev.type === "feedback") setMessages((m) => m.map((x) => (x.id === ev.messageId || x.id === tempId ? { ...x, id: ev.messageId, meta: { ...x.meta, feedback: ev.feedback } } : x)));
          else if (ev.type === "delta") {
            text += ev.text;
            setStreaming(text);
          } else if (ev.type === "done") {
            finished = ev.finished;
            setMessages((m) => [...m, { id: ev.messageId, role: "interviewer", content: text.trim(), meta: { questionIndex: ev.questionIndex, isFollowUp: ev.isFollowUp } }]);
          } else if (ev.type === "error") throw new Error(ev.message);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      if (content) {
        setMessages((m) => m.filter((x) => x.id !== tempId));
        setDraft(content);
      }
    } finally {
      setStreaming(null);
      setBusy(false);
    }
    if (finished) await end();
  };

  useEffect(() => {
    if (opened.current || status !== "active" || initialMessages.length) return;
    opened.current = true;
    send(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = () => {
    const v = draft.trim();
    if (!v || busy) return;
    setDraft("");
    send(v);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link href={`/prep/${spaceId}/mock`} className="text-sm font-semibold text-violet hover:underline">
          All sessions
        </Link>
        <span className="text-sm text-muted">·</span>
        <span className="text-sm font-semibold text-ink-soft">
          {status === "completed" ? "Session complete" : `Question ${Math.min(qIndex, config.questionCount)} of ${config.questionCount}`}
        </span>
        <Progress value={(status === "completed" ? 1 : (qIndex - 1) / config.questionCount) * 100} className="min-w-24 flex-1" />
        {status === "active" && messages.some((m) => m.role === "candidate") && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => confirm("End the session now and get your report?") && end()}
            loading={ending}
            disabled={busy}
          >
            <Flag className="size-4" aria-hidden /> End & get report
          </Button>
        )}
      </div>

      <ol className="space-y-4" aria-live="polite">
        {messages
          .filter((m) => m.role !== "system")
          .map((m) => (
            <li key={m.id} className="appear">
              {m.role === "interviewer" ? (
                <Bubble who={who} followUp={m.meta.isFollowUp} topic={m.meta.topicName}>
                  <RichText text={m.content} />
                </Bubble>
              ) : (
                <div className="flex flex-col items-end gap-2">
                  <div className="max-w-[88%] whitespace-pre-wrap rounded-[24px] rounded-tr-md bg-ink px-5 py-3.5 text-on-ink">{m.content}</div>
                  <span className="pr-2 text-xs text-muted">{candidateName || "You"}</span>
                  {showFeedbackInline && m.meta.feedback && finalAnswerIds.has(m.id) && <FeedbackCard f={m.meta.feedback} />}
                </div>
              )}
            </li>
          ))}
        {streaming !== null && (
          <li>
            <Bubble who={who}>
              {streaming ? <RichText text={streaming} /> : <Typing label={busy && messages.length ? "Reviewing your answer…" : "Joining…"} />}
            </Bubble>
          </li>
        )}
      </ol>

      {error && (
        <p role="alert" className="mt-4 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-medium text-coral">
          {error}
          {status === "active" && !messages.length && (
            <button className="ml-2 underline" onClick={() => send(null)}>
              Retry
            </button>
          )}
        </p>
      )}

      {ending && !report && (
        <Panel className="mt-6 flex items-center gap-3">
          <LogoMark className="size-10 animate-pulse motion-reduce:animate-none" />
          <p className="font-semibold">Writing your report…</p>
        </Panel>
      )}

      {report && <Report report={report} spaceId={spaceId} exam={exam} />}

      {status === "active" && !report && (
        <div className="sticky bottom-24 mt-6 lg:bottom-4">
          <div className="rounded-[28px] bg-panel p-2 shadow-soft ring-1 ring-line">
            <Textarea
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  submit();
                }
              }}
              placeholder={busy ? "Wait for the next question…" : "Type your answer as you'd say it…"}
              disabled={busy || ending}
              aria-label="Your answer"
              className="resize-none border-0 bg-transparent focus:ring-0"
            />
            <div className="flex items-center justify-between gap-2 px-2 pb-1">
              <span className="text-xs text-muted">{draft.trim() ? `${draft.trim().split(/\s+/).length} words · ⌘/Ctrl + Enter to send` : "Tip: answer out loud first, then type it."}</span>
              <Button size="sm" onClick={submit} disabled={!draft.trim() || busy || ending}>
                <Send className="size-4" aria-hidden /> Send
              </Button>
            </div>
          </div>
        </div>
      )}
      <div ref={bottom} />
    </div>
  );
}

function Bubble({ who, followUp, topic, children }: { who: string; followUp?: boolean; topic?: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#c3b3ff] to-violet text-white" aria-hidden>
        <Sparkles className="size-5" />
      </span>
      <div className="min-w-0 max-w-[88%]">
        <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-muted">
          <span className="font-semibold text-ink-soft">{who}</span>
          {followUp && <Badge tone="amber">Follow-up</Badge>}
          {topic && !followUp && <span>{topic}</span>}
        </div>
        <div className="rounded-[24px] rounded-tl-md bg-panel px-5 py-3.5 shadow-soft">{children}</div>
      </div>
    </div>
  );
}

function Typing({ label }: { label: string }) {
  return (
    <span className="flex items-center gap-2 text-sm text-muted">
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span key={i} className="size-1.5 animate-bounce rounded-full bg-violet" style={{ animationDelay: `${i * 120}ms` }} />
        ))}
      </span>
      {label}
    </span>
  );
}

function scoreTone(s: number) {
  return s >= 4 ? "mint" : s >= 3 ? "amber" : "coral";
}

export function FeedbackCard({ f }: { f: MockFeedback }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="w-full max-w-[88%] rounded-[24px] border border-line bg-panel-soft p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold">Feedback</span>
        <Badge tone={scoreTone(f.overall)}>{f.overall.toFixed(1)} / 5</Badge>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {f.scores.map((s) => (
          <div key={s.dimension} title={s.reason} className="text-center">
            <div className="h-1.5 overflow-hidden rounded-full bg-violet/15">
              <div className="h-full rounded-full bg-violet" style={{ width: `${(s.score / 5) * 100}%` }} />
            </div>
            <span className="mt-1 block truncate text-[11px] capitalize text-muted">{s.dimension}</span>
          </div>
        ))}
      </div>
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        {f.didWell.length > 0 && (
          <div>
            <p className="font-semibold text-mint">What you did well</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-soft">
              {f.didWell.map((x, i) => <li key={i}>{x}</li>)}
            </ul>
          </div>
        )}
        {f.missing.length > 0 && (
          <div>
            <p className="font-semibold text-coral">What was missing</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-soft">
              {f.missing.map((x, i) => <li key={i}>{x}</li>)}
            </ul>
          </div>
        )}
      </div>
      <button onClick={() => setOpen(!open)} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-violet" aria-expanded={open}>
        Model answer and talking points <ChevronDown className={cn("size-4 transition", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div className="mt-2 space-y-3 text-sm">
          <RichText text={f.modelAnswer} className="rounded-2xl bg-panel p-3 text-ink-soft" />
          {f.talkingPoints.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-4 text-ink-soft">
              {f.talkingPoints.map((x, i) => <li key={i}>{x}</li>)}
            </ul>
          )}
          {f.isGeneral && <p className="text-xs text-muted">Includes general knowledge — not only from your material.</p>}
        </div>
      )}
    </div>
  );
}

function Report({ report, spaceId, exam }: { report: MockReport; spaceId: string; exam: boolean }) {
  return (
    <Panel className="mt-8 space-y-6 p-6 sm:p-8">
      <div className="flex flex-wrap items-center gap-6">
        <ScoreRing score={report.overallScore} />
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-bold">Your {exam ? "exam" : "interview"} report</h2>
          <p className="mt-1 text-ink-soft">{report.summary}</p>
        </div>
      </div>
      {report.dimensionAverages.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-5">
          {report.dimensionAverages.map((d) => (
            <div key={d.dimension} className="rounded-2xl bg-panel-soft p-3 text-center">
              <p className="text-2xl font-bold">{d.score.toFixed(1)}</p>
              <p className="text-xs capitalize text-muted">{d.dimension}</p>
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <h3 className="font-bold text-mint">Strengths</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-soft">{report.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </div>
        <div>
          <h3 className="font-bold text-coral">Weak topics</h3>
          {report.weakTopics.length ? (
            <ul className="mt-2 space-y-1.5">
              {report.weakTopics.map((t, i) => (
                <li key={i}>
                  <span className="font-semibold">{t.name}</span> <span className="text-sm text-muted">— {t.reason}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-ink-soft">No weak topics this time.</p>
          )}
        </div>
      </div>
      <div>
        <h3 className="font-bold">Practise next</h3>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-ink-soft">{report.nextSteps.map((s, i) => <li key={i}>{s}</li>)}</ol>
      </div>
      <div className="flex flex-wrap gap-2">
        <LinkButton href={`/prep/${spaceId}/mock`}>Start another session</LinkButton>
        <LinkButton href={`/prep/${spaceId}/flashcards`} variant="outline">Drill flashcards</LinkButton>
      </div>
    </Panel>
  );
}

/** Overall score out of 5 as a filled ring. */
function ScoreRing({ score }: { score: number }) {
  const r = 48;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, score / 5));
  const tone = score >= 4 ? "var(--mint)" : score >= 3 ? "var(--violet)" : score > 0 ? "var(--coral)" : "var(--line)";
  return (
    <div className="relative grid size-28 shrink-0 place-items-center" role="img" aria-label={score ? `Overall score ${score.toFixed(1)} out of 5` : "No score yet"}>
      <svg viewBox="0 0 112 112" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="56" cy="56" r={r} fill="none" stroke="var(--line)" strokeWidth="10" />
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          stroke={tone}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          className="ring-draw"
          style={{ ["--full" as string]: c }}
        />
      </svg>
      <span className="relative text-center leading-none">
        <span className="block text-3xl font-bold">{score ? score.toFixed(1) : "—"}</span>
        <span className="text-xs font-semibold text-muted">out of 5</span>
      </span>
    </div>
  );
}
