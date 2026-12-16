"use client";

import { useRef, useState } from "react";
import { FileUp, X, FileText } from "lucide-react";
import { Input, Textarea } from "./ui";
import { cn } from "@/lib/utils";

export type MaterialValue = { files: File[]; text: string; textTitle: string };
export const emptyMaterial: MaterialValue = { files: [], text: "", textTitle: "" };

const ACCEPT = ".pdf,.docx,.txt,.md,.markdown";
// Hosts like Vercel cap a request body (4.5 MB there), so NEXT_PUBLIC_UPLOAD_LIMIT_MB caps all
// files sent together. Without it, each file may be up to 15 MB.
const TOTAL_MB = Number(process.env.NEXT_PUBLIC_UPLOAD_LIMIT_MB) || 0;
const MAX_MB = TOTAL_MB || 15;

export function materialToForm(v: MaterialValue) {
  const fd = new FormData();
  v.files.forEach((f) => fd.append("files", f));
  if (v.text.trim()) {
    fd.append("text", v.text);
    fd.append("textTitle", v.textTitle || "Pasted notes");
  }
  return fd;
}

export const hasMaterial = (v: MaterialValue) => v.files.length > 0 || v.text.trim().length > 0;

/** Drag-and-drop files + paste text. Validates type and size client-side (the server re-checks). */
export function MaterialInput({ value, onChange }: { value: MaterialValue; onChange: (v: MaterialValue) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"files" | "paste">("files");

  const add = (list: FileList | null) => {
    if (!list) return;
    const ok: File[] = [];
    let total = value.files.reduce((n, f) => n + f.size, 0);
    for (const f of Array.from(list)) {
      const ext = f.name.toLowerCase().split(".").pop();
      if (!["pdf", "docx", "txt", "md", "markdown"].includes(ext ?? "")) {
        setError(`“${f.name}” isn't supported. Use PDF, DOCX, TXT or Markdown.`);
        continue;
      }
      if (f.size > MAX_MB * 1024 * 1024) {
        setError(`“${f.name}” is over ${MAX_MB} MB.`);
        continue;
      }
      if (TOTAL_MB && total + f.size > TOTAL_MB * 1024 * 1024) {
        setError(`Files can add up to ${TOTAL_MB} MB at a time. Add “${f.name}” in a separate upload.`);
        continue;
      }
      total += f.size;
      ok.push(f);
    }
    if (ok.length) setError(null);
    onChange({ ...value, files: [...value.files, ...ok].slice(0, 10) });
  };

  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-full bg-panel-soft p-1" role="tablist">
        {(["files", "paste"] as const).map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn("rounded-full px-4 py-2 text-sm font-semibold transition", tab === t ? "bg-ink text-on-ink" : "text-muted hover:text-ink")}
          >
            {t === "files" ? "Upload files" : "Paste text"}
          </button>
        ))}
      </div>

      {tab === "files" ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            add(e.dataTransfer.files);
          }}
          className={cn(
            "flex flex-col items-center rounded-[24px] border-2 border-dashed px-6 py-10 text-center transition",
            drag ? "border-violet bg-violet-soft" : "border-line bg-panel-soft/50",
          )}
        >
          <span className="grid size-14 place-items-center rounded-full bg-violet-soft text-violet">
            <FileUp className="size-6" aria-hidden />
          </span>
          <p className="mt-3 font-semibold">Drop files here</p>
          <p className="text-sm text-muted">PDF, Word, TXT or Markdown · {TOTAL_MB ? `up to ${TOTAL_MB} MB in total` : `up to ${MAX_MB} MB each`}</p>
          <button type="button" onClick={() => ref.current?.click()} className="mt-4 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-on-ink hover:bg-ink-soft">
            Choose files
          </button>
          <input ref={ref} type="file" multiple accept={ACCEPT} className="sr-only" onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
        </div>
      ) : (
        <div className="space-y-2">
          <Input placeholder="Title (e.g. Job description, Lecture 3 notes)" value={value.textTitle} onChange={(e) => onChange({ ...value, textTitle: e.target.value })} />
          <Textarea
            rows={9}
            placeholder="Paste a job description, notes, a syllabus or a list of topics…"
            value={value.text}
            onChange={(e) => onChange({ ...value, text: e.target.value })}
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-coral">
          {error}
        </p>
      )}

      {(value.files.length > 0 || value.text.trim()) && (
        <ul className="space-y-2">
          {value.files.map((f, i) => (
            <li key={f.name + i} className="flex items-center gap-3 rounded-2xl bg-panel-soft px-4 py-2.5">
              <FileText className="size-4 text-violet" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.name}</span>
              <span className="text-xs text-muted">{(f.size / 1024).toFixed(0)} KB</span>
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => onChange({ ...value, files: value.files.filter((_, j) => j !== i) })} className="text-muted hover:text-coral">
                <X className="size-4" />
              </button>
            </li>
          ))}
          {value.text.trim() && tab === "files" && (
            <li className="flex items-center gap-3 rounded-2xl bg-panel-soft px-4 py-2.5 text-sm">
              <FileText className="size-4 text-violet" aria-hidden />
              <span className="flex-1 font-medium">{value.textTitle || "Pasted notes"}</span>
              <span className="text-xs text-muted">{value.text.trim().split(/\s+/).length} words</span>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
