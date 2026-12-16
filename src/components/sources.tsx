import { FileText, Globe } from "lucide-react";
import type { SourceInfo } from "@/lib/data/queries";

/** Citations for a generated item. Expand to read the exact passage it came from. */
export function Sources({ sources, general }: { sources: (SourceInfo | undefined)[]; general?: boolean }) {
  const list = sources.filter((s): s is SourceInfo => !!s);
  const isGeneral = general ?? (list.length === 0 || list.every((s) => s.isGeneral));
  if (isGeneral) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-soft px-2 py-0.5 text-[11px] font-semibold text-[#9a6d07] dark:text-amber" title="Not from your material">
        <Globe className="size-3" aria-hidden /> General knowledge — not from your material
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap gap-1">
      {list.slice(0, 3).map((s) => (
        <details key={s.chunkId} className="group relative">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 rounded-full bg-panel-soft px-2 py-0.5 text-[11px] font-semibold text-muted hover:text-violet [&::-webkit-details-marker]:hidden">
            <FileText className="size-3" aria-hidden /> from: {s.label}
          </summary>
          <div className="absolute left-0 z-20 mt-1 w-72 max-w-[80vw] rounded-2xl border border-line bg-panel p-3 text-xs leading-relaxed text-ink-soft shadow-soft">
            {s.excerpt}
          </div>
        </details>
      ))}
    </span>
  );
}
