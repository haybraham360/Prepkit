"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, BookOpen, Briefcase, GraduationCap, Check } from "lucide-react";
import { Button, Field, Input, Panel, Textarea } from "@/components/ui";
import { MaterialInput, emptyMaterial, hasMaterial, materialToForm, type MaterialValue } from "@/components/material-input";
import { cn } from "@/lib/utils";

type Goal = "interview" | "exam" | "general";

const GOALS: { id: Goal; title: string; body: string; icon: typeof Briefcase }[] = [
  { id: "interview", title: "Interview", body: "A job interview: technical, behavioral, system design or a mix.", icon: Briefcase },
  { id: "exam", title: "Exam", body: "A test or certification with a set format and date.", icon: GraduationCap },
  { id: "general", title: "General study", body: "Learn and remember material, no fixed test.", icon: BookOpen },
];

const STEPS = ["Goal", "Details", "Material"];

function Choice<T extends string>({ value, options, onChange, label }: { value: T | undefined; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-semibold text-ink-soft">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            type="button"
            key={o.id}
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
            className={cn(
              "rounded-full border px-4 py-2 text-sm font-semibold transition",
              value === o.id ? "border-ink bg-ink text-on-ink" : "border-line bg-panel text-ink-soft hover:border-violet/50",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function NewPrepWizard({ aiEnabled }: { aiEnabled: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [goal, setGoal] = useState<Goal>("interview");
  const [title, setTitle] = useState("");
  const [ctx, setCtx] = useState<Record<string, string>>({ interviewType: "technical", examFormat: "mixed" });
  const [material, setMaterial] = useState<MaterialValue>(emptyMaterial);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const set = (k: string, v: string) => setCtx((c) => ({ ...c, [k]: v }));
  const suggestedTitle =
    goal === "interview" ? (ctx.role ? `${ctx.role} interview${ctx.company ? ` at ${ctx.company}` : ""}` : "") : goal === "exam" ? (ctx.subject ? `${ctx.subject} exam` : "") : "";
  const finalTitle = title.trim() || suggestedTitle;

  const canNext = step === 0 || (step === 1 && finalTitle.length >= 2);

  const submit = async () => {
    setError(null);
    try {
      setBusy("Creating your Prep Space…");
      const context: Record<string, unknown> = {};
      const keys = goal === "interview" ? ["role", "seniority", "company", "interviewType", "date", "notes"] : goal === "exam" ? ["subject", "level", "examFormat", "durationMinutes", "date", "notes"] : ["date", "notes"];
      for (const k of keys) if (ctx[k]) context[k] = k === "durationMinutes" ? Number(ctx[k]) : ctx[k];
      const res = await fetch("/api/prep", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title: finalTitle, goalType: goal, context }) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Couldn't create the Prep Space.");
      const id = body.id as string;

      if (hasMaterial(material)) {
        setBusy("Uploading your material…");
        const up = await fetch(`/api/prep/${id}/documents`, { method: "POST", body: materialToForm(material) });
        if (!up.ok) {
          const b = await up.json().catch(() => ({}));
          // The space exists; take the learner there so they can fix the upload.
          router.push(`/prep/${id}/material?error=${encodeURIComponent(b.error ?? "Upload failed")}`);
          return;
        }
      }
      setBusy("Starting generation…");
      await fetch(`/api/prep/${id}/generate`, { method: "POST" });
      router.push(`/prep/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center gap-3">
        <button
          type="button"
          onClick={() => (step === 0 ? router.back() : setStep(step - 1))}
          aria-label="Back"
          className="grid size-11 place-items-center rounded-full bg-panel shadow-soft ring-1 ring-line hover:bg-violet-soft"
        >
          <ArrowLeft className="size-5" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">New Prep Space</h1>
          <ol className="mt-1 flex gap-3 text-sm" aria-label="Progress">
            {STEPS.map((s, i) => (
              <li key={s} className={cn("flex items-center gap-1.5 font-semibold", i === step ? "text-violet" : i < step ? "text-ink-soft" : "text-muted/70")} aria-current={i === step ? "step" : undefined}>
                <span className={cn("grid size-5 place-items-center rounded-full text-[11px]", i < step ? "bg-violet text-white" : i === step ? "bg-violet-soft" : "bg-panel-soft")}>
                  {i < step ? <Check className="size-3" /> : i + 1}
                </span>
                {s}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <Panel className="p-5 sm:p-7">
        {step === 0 && (
          <div>
            <h2 className="text-xl font-bold">What are you preparing for?</h2>
            <div className="mt-4 grid gap-3">
              {GOALS.map((g) => (
                <button
                  type="button"
                  key={g.id}
                  onClick={() => setGoal(g.id)}
                  aria-pressed={goal === g.id}
                  className={cn("flex items-center gap-4 rounded-[22px] border-2 p-4 text-left transition", goal === g.id ? "border-violet bg-violet-soft" : "border-line hover:border-violet/40")}
                >
                  <span className={cn("grid size-12 shrink-0 place-items-center rounded-full", goal === g.id ? "bg-violet text-white" : "bg-panel-soft text-violet")}>
                    <g.icon className="size-5" aria-hidden />
                  </span>
                  <span>
                    <span className="block font-bold">{g.title}</span>
                    <span className="block text-sm text-muted">{g.body}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold">Tell us the details</h2>
            {goal === "interview" && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Role" htmlFor="role">
                    <Input id="role" placeholder="Frontend Developer" value={ctx.role ?? ""} onChange={(e) => set("role", e.target.value)} />
                  </Field>
                  <Field label="Company (optional)" htmlFor="company">
                    <Input id="company" placeholder="Acme" value={ctx.company ?? ""} onChange={(e) => set("company", e.target.value)} />
                  </Field>
                </div>
                <Choice
                  label="Seniority"
                  value={ctx.seniority}
                  onChange={(v) => set("seniority", v)}
                  options={["Intern", "Junior", "Mid-level", "Senior", "Lead"].map((s) => ({ id: s, label: s }))}
                />
                <Choice
                  label="Interview type"
                  value={ctx.interviewType}
                  onChange={(v) => set("interviewType", v)}
                  options={[
                    { id: "technical", label: "Technical" },
                    { id: "behavioral", label: "Behavioral" },
                    { id: "system_design", label: "System design" },
                    { id: "mixed", label: "Mixed" },
                  ]}
                />
              </>
            )}
            {goal === "exam" && (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Subject" htmlFor="subject">
                    <Input id="subject" placeholder="Biology" value={ctx.subject ?? ""} onChange={(e) => set("subject", e.target.value)} />
                  </Field>
                  <Field label="Level" htmlFor="level">
                    <Input id="level" placeholder="GCSE, A-level, Year 2…" value={ctx.level ?? ""} onChange={(e) => set("level", e.target.value)} />
                  </Field>
                </div>
                <Choice
                  label="Exam format"
                  value={ctx.examFormat}
                  onChange={(v) => set("examFormat", v)}
                  options={[
                    { id: "mcq", label: "Multiple choice" },
                    { id: "short_answer", label: "Short answer" },
                    { id: "essay", label: "Essay" },
                    { id: "mixed", label: "Mixed" },
                  ]}
                />
                <Field label="Duration in minutes (optional)" htmlFor="dur">
                  <Input id="dur" type="number" min={5} max={600} className="max-w-40" value={ctx.durationMinutes ?? ""} onChange={(e) => set("durationMinutes", e.target.value)} />
                </Field>
              </>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Date (optional)" htmlFor="date" hint="We'll plan your days around it.">
                <Input id="date" type="date" min={new Date().toISOString().slice(0, 10)} value={ctx.date ?? ""} onChange={(e) => set("date", e.target.value)} />
              </Field>
              <Field label="Name this Prep Space" htmlFor="title">
                <Input id="title" placeholder={suggestedTitle || "e.g. AWS Solutions Architect"} value={title} onChange={(e) => setTitle(e.target.value)} />
              </Field>
            </div>
            <Field label="Anything else? (optional)" htmlFor="notes" hint="e.g. “Weak on CSS layout”, “Focus on chapters 3–5”.">
              <Textarea id="notes" rows={2} value={ctx.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
            </Field>
          </div>
        )}

        {step === 2 && (
          <div>
            <h2 className="text-xl font-bold">Add your material</h2>
            <p className="mb-4 mt-1 text-sm text-muted">
              {goal === "interview"
                ? "A job description, docs for the tech stack, topic lists, your notes."
                : goal === "exam"
                  ? "Lecture notes, slides, textbook chapters, past papers, the syllabus."
                  : "Anything you want to learn from."}{" "}
              {aiEnabled
                ? "You can skip this — we'll plan the essentials from your goal and label them as general knowledge."
                : "You can skip this for common subjects — starter packs fill the gaps, labelled as general knowledge."}
            </p>
            <MaterialInput value={material} onChange={setMaterial} />
          </div>
        )}

        {error && (
          <p role="alert" className="mt-4 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-medium text-coral">
            {error}
          </p>
        )}

        <div className="mt-7 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {step < 2 ? (
            <Button size="lg" disabled={!canNext} onClick={() => setStep(step + 1)}>
              Continue
            </Button>
          ) : (
            <Button size="lg" onClick={submit} loading={!!busy}>
              {busy ?? (hasMaterial(material) ? "Build my study kit" : "Build from my goal")}
            </Button>
          )}
        </div>
      </Panel>
    </div>
  );
}
