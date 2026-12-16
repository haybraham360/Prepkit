"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button, Progress } from "./ui";

type Job = { id: string; status: "queued" | "running" | "succeeded" | "failed"; progress: number; stage: string; error: string | null };

/** Polls a generation job and refreshes the page when it finishes. */
export function JobProgress({ initial, spaceId, compact }: { initial: Job; spaceId: string; compact?: boolean }) {
  const router = useRouter();
  const [job, setJob] = useState<Job>(initial);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    if (job.status === "succeeded" || job.status === "failed") return;
    let stop = false;
    const tick = async () => {
      try {
        const res = await fetch(`/api/jobs/${job.id}`, { cache: "no-store" });
        if (res.ok) {
          const next: Job = await res.json();
          if (stop) return;
          setJob(next);
          if (next.status === "succeeded" || next.status === "failed") {
            router.refresh();
            return;
          }
        }
      } catch {
        /* network blip: keep polling */
      }
      if (!stop) setTimeout(tick, 1200);
    };
    const t = setTimeout(tick, 800);
    return () => {
      stop = true;
      clearTimeout(t);
    };
  }, [job.id, job.status, router]);

  const retry = async () => {
    setRetrying(true);
    const res = await fetch(`/api/prep/${spaceId}/generate`, { method: "POST" });
    const body = await res.json().catch(() => ({}));
    setRetrying(false);
    if (res.ok) setJob({ id: body.jobId, status: "queued", progress: 0, stage: "Queued", error: null });
  };

  if (job.status === "failed") {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl bg-coral-soft px-4 py-3 text-sm text-coral">
        <AlertTriangle className="size-4 shrink-0" aria-hidden />
        <span className="flex-1 font-medium">{job.error ?? "Generation failed."}</span>
        <Button size="sm" variant="danger" onClick={retry} loading={retrying}>
          Retry
        </Button>
      </div>
    );
  }
  if (job.status === "succeeded") return null;
  return (
    <div className={compact ? "space-y-1.5" : "space-y-2 rounded-2xl bg-violet-soft/60 p-4"} aria-live="polite">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="flex items-center gap-2 font-semibold text-ink-soft">
          <Loader2 className="size-4 animate-spin text-violet" aria-hidden />
          {job.stage}
        </span>
        <span className="font-bold text-violet">{job.progress}%</span>
      </div>
      <Progress value={job.progress} />
    </div>
  );
}
