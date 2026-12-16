import { Fragment } from "react";
import { cn } from "@/lib/utils";

/**
 * Minimal, safe renderer for generated text: paragraphs, fenced code blocks,
 * `inline code` and **bold**. No HTML is ever injected.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const parts = text.split(/```[\w-]*\n?([\s\S]*?)```/g);
  return (
    <div className={cn("prose-study", className)}>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <pre key={i}>
            <code>{part.replace(/\n$/, "")}</code>
          </pre>
        ) : (
          <Fragment key={i}>
            {part
              .split(/\n{2,}/)
              .map((p) => p.trim())
              .filter(Boolean)
              .map((p, j) => (
                <p key={j}>
                  <Inline text={p} />
                </p>
              ))}
          </Fragment>
        ),
      )}
    </div>
  );
}

export function Inline({ text }: { text: string }) {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\n)/g);
  return (
    <>
      {tokens.map((t, i) => {
        if (t === "\n") return <br key={i} />;
        if (t.startsWith("`") && t.endsWith("`") && t.length > 2) return <code key={i}>{t.slice(1, -1)}</code>;
        if (t.startsWith("**") && t.endsWith("**") && t.length > 4) return <strong key={i}>{t.slice(2, -2)}</strong>;
        return <Fragment key={i}>{t}</Fragment>;
      })}
    </>
  );
}
