import type { ReactNode } from "react";
import { LogoMark } from "./logo";

/** Full-width message for 404s and errors, in the app's own voice. */
export function StatusPage({ code, title, body, children }: { code?: string; title: string; body: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center sm:py-24">
      <div className="relative">
        <LogoMark className="size-20 -rotate-6 opacity-90" />
        {code && (
          <span className="absolute -bottom-2 -right-6 rounded-full bg-ink px-2.5 py-1 text-xs font-bold text-on-ink">{code}</span>
        )}
      </div>
      <h1 className="mt-8 text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 leading-relaxed text-muted">{body}</p>
      <div className="mt-7 flex flex-wrap justify-center gap-2">{children}</div>
    </div>
  );
}
