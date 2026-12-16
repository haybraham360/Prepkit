import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { AlertTriangle, Lightbulb } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getOwnedSpace } from "@/lib/data/access";
import { getDb, schema } from "@/lib/db";
import { getSourceMap } from "@/lib/data/queries";
import { RichText, Inline } from "@/components/rich-text";
import { Sources } from "@/components/sources";
import { Badge, EmptyState, LinkButton, Panel } from "@/components/ui";

const PRIORITY = ["", "Top priority", "High priority", "Medium priority", "Lower priority", "Nice to know"];

export default async function LearnPage(props: PageProps<"/prep/[id]/learn">) {
  const user = await requireUser();
  const { id } = await props.params;
  const space = await getOwnedSpace(user.id, id);
  if (!space) notFound();
  const db = await getDb();
  const [topics, kps, sources] = await Promise.all([
    db.select().from(schema.topics).where(eq(schema.topics.prepSpaceId, id)).orderBy(asc(schema.topics.priority), asc(schema.topics.position)),
    db.select().from(schema.keyPoints).where(eq(schema.keyPoints.prepSpaceId, id)).orderBy(desc(schema.keyPoints.importance)),
    getSourceMap(id),
  ]);
  if (!topics.length) {
    return <EmptyState title="Nothing to learn yet" body="Build your study kit first — breakdowns appear here." action={<LinkButton href={`/prep/${id}`}>Go to overview</LinkButton>} />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] [&>*]:min-w-0">
      <nav aria-label="Topics" className="lg:sticky lg:top-8 lg:self-start">
        <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-1 lg:overflow-visible">
          {topics.map((t) => (
            <li key={t.id} className="shrink-0">
              <a href={`#t-${t.id}`} className="block rounded-2xl px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-panel lg:whitespace-normal">
                {t.name}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 space-y-6">
        {topics.map((t) => {
          const points = kps.filter((k) => k.topicId === t.id);
          return (
            <Panel key={t.id} id={`t-${t.id}`} className="scroll-mt-6">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={t.priority <= 2 ? "coral" : t.priority === 3 ? "amber" : "sky"}>{PRIORITY[t.priority]}</Badge>
                {t.isGeneral && <Sources sources={[]} general />}
              </div>
              <h2 className="mt-3 text-2xl font-bold tracking-tight">{t.name}</h2>
              <p className="mt-1 text-[17px] text-ink-soft">{t.summary}</p>

              {t.explanation && t.explanation !== t.summary && (
                <div className="mt-5">
                  <h3 className="mb-2 font-bold">In plain terms</h3>
                  <RichText text={t.explanation} className="text-ink-soft" />
                </div>
              )}

              {points.length > 0 && (
                <div className="mt-6">
                  <h3 className="mb-3 font-bold">Key points</h3>
                  <ul className="space-y-3">
                    {points.map((k) => (
                      <li key={k.id} className="rounded-2xl bg-panel-soft p-4">
                        <div className="flex gap-3">
                          <Importance value={k.importance} />
                          <div className="min-w-0 flex-1">
                            <p className="leading-relaxed"><Inline text={k.content} /></p>
                            <div className="mt-2">
                              <Sources sources={k.sourceChunkIds.map((s) => sources.get(s))} />
                            </div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {t.pitfalls.length > 0 && (
                <div className="mt-6 rounded-2xl bg-coral-soft/60 p-4">
                  <h3 className="mb-2 flex items-center gap-2 font-bold text-coral">
                    <AlertTriangle className="size-4" aria-hidden /> Common pitfalls
                  </h3>
                  <ul className="list-disc space-y-1 pl-5 text-ink-soft">
                    {t.pitfalls.map((p, i) => (
                      <li key={i}><Inline text={p} /></li>
                    ))}
                  </ul>
                </div>
              )}

              {t.examples.length > 0 && (
                <div className="mt-6">
                  <h3 className="mb-2 flex items-center gap-2 font-bold">
                    <Lightbulb className="size-4 text-amber" aria-hidden /> Examples
                  </h3>
                  <div className="space-y-2">
                    {t.examples.map((e, i) => (
                      <RichText key={i} text={e} className="text-ink-soft" />
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap gap-2">
                <LinkButton href={`/prep/${id}/flashcards?topic=${t.id}`} variant="soft" size="sm">Drill these cards</LinkButton>
                <LinkButton href={`/prep/${id}/quiz?topic=${t.id}`} variant="outline" size="sm">Quiz me on this</LinkButton>
              </div>
            </Panel>
          );
        })}
        <p className="text-center text-sm text-muted">
          Something look off? <Link href={`/prep/${id}/material`} className="font-semibold text-violet hover:underline">Update your material</Link> and regenerate.
        </p>
      </div>
    </div>
  );
}

function Importance({ value }: { value: number }) {
  return (
    <span className="mt-1 flex shrink-0 gap-0.5" aria-label={`Importance ${value} of 5`} title={`Importance ${value}/5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={`h-3.5 w-1 rounded-full ${i <= value ? "bg-violet" : "bg-violet/15"}`} />
      ))}
    </span>
  );
}
