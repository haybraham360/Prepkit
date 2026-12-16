"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, FileText, Globe, Trash2 } from "lucide-react";
import { Button, Panel, SectionTitle } from "@/components/ui";
import { MaterialInput, emptyMaterial, hasMaterial, materialToForm, type MaterialValue } from "@/components/material-input";
import { GenerateButton } from "@/components/generate-button";

type Doc = {
  id: string;
  fileName: string;
  fileType: string;
  sizeBytes: number;
  status: string;
  error: string | null;
  pageCount: number | null;
  chunks: number;
  createdAt: string;
};

export function MaterialManager({ spaceId, docs, initialError }: { spaceId: string; docs: Doc[]; initialError: string | null }) {
  const router = useRouter();
  const [material, setMaterial] = useState<MaterialValue>(emptyMaterial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [removing, setRemoving] = useState<string | null>(null);
  const pending = docs.some((d) => d.status === "uploaded");

  const upload = async () => {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/prep/${spaceId}/documents`, { method: "POST", body: materialToForm(material) });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(body.error ?? "Upload failed.");
    setMaterial(emptyMaterial);
    router.refresh();
  };

  const remove = async (doc: Doc) => {
    if (!confirm(`Remove “${doc.fileName}”? Regenerate the kit afterwards to update it.`)) return;
    setRemoving(doc.id);
    await fetch(`/api/prep/${spaceId}/documents/${doc.id}`, { method: "DELETE" });
    setRemoving(null);
    router.refresh();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px] [&>*]:min-w-0">
      <section>
        <SectionTitle action={docs.length > 0 && <GenerateButton spaceId={spaceId} label={pending ? "Build kit with new material" : "Regenerate kit"} variant={pending ? "primary" : "outline"} />}>
          Your material
        </SectionTitle>
        {pending && (
          <p className="mb-3 rounded-2xl bg-amber-soft px-4 py-3 text-sm font-medium text-[#8a6207] dark:text-amber">
            New material is waiting. Regenerate the kit to include it.
          </p>
        )}
        {docs.length === 0 ? (
          <p className="rounded-[24px] border-2 border-dashed border-line p-8 text-center text-muted">No material yet. Add some on the right.</p>
        ) : (
          <ul className="space-y-2">
            {docs.map((d) => (
              <li key={d.id} className="flex items-center gap-3 rounded-[22px] bg-panel p-4 shadow-soft">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-violet-soft text-violet">
                  {d.fileType === "pack" ? <Globe className="size-5" aria-hidden /> : <FileText className="size-5" aria-hidden />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{d.fileName}</p>
                  <p className="text-xs text-muted">
                    {d.fileType === "pack" ? "General knowledge starter pack" : d.fileType === "paste" ? "Pasted text" : d.fileType.toUpperCase()}
                    {d.pageCount ? ` · ${d.pageCount} pages` : ""}
                    {d.sizeBytes ? ` · ${(d.sizeBytes / 1024).toFixed(0)} KB` : ""}
                    {d.chunks ? ` · ${d.chunks} sections indexed` : ""}
                  </p>
                  {d.error && <p className="mt-1 text-xs font-medium text-coral">{d.error}</p>}
                </div>
                <StatusPill status={d.status} />
                <button
                  type="button"
                  onClick={() => remove(d)}
                  disabled={removing === d.id}
                  aria-label={`Remove ${d.fileName}`}
                  className="grid size-9 place-items-center rounded-full text-muted hover:bg-coral-soft hover:text-coral disabled:opacity-40"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <SectionTitle>Add more</SectionTitle>
        <Panel>
          <MaterialInput value={material} onChange={setMaterial} />
          {error && (
            <p role="alert" className="mt-3 rounded-2xl bg-coral-soft px-4 py-3 text-sm font-medium text-coral">
              {error}
            </p>
          )}
          <Button className="mt-4 w-full" onClick={upload} loading={busy} disabled={!hasMaterial(material)}>
            Upload
          </Button>
        </Panel>
      </section>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  if (status === "ready") return <CheckCircle2 className="size-5 text-mint" aria-label="Ready" />;
  if (status === "failed") return <AlertTriangle className="size-5 text-coral" aria-label="Failed" />;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-soft px-2 py-1 text-xs font-semibold text-[#8a6207] dark:text-amber">
      <Clock className="size-3" aria-hidden /> {status === "processing" ? "Reading" : "Waiting"}
    </span>
  );
}
