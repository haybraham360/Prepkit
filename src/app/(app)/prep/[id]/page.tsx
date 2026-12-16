import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq, inArray } from "drizzle-orm";
import { Layers, ListChecks, MessagesSquare, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getOwnedSpace } from "@/lib/data/access";
import { computeReadiness, getSourceMap } from "@/lib/data/queries";
import { getDb, schema } from "@/lib/db";
import { JobProgress } from "@/components/job-progress";
import { GenerateButton } from "@/components/generate-button";
import { Sources } from "@/components/sources";
import { Inline } from "@/components/rich-text";
import { Panel, Progress, Ring, SectionTitle, EmptyState } from "@/components/ui";
import { cn } from "@/lib/utils";

export default async function SpaceOverview(props: PageProps<"/prep/[id]">) {
  const user = await requireUser();
  const { id } = await props.params;
  const space = await getOwnedSpace(user.id, id);
  if (!space) notFound();
  const db = await getDb();
  const [[job], readiness, docs] = await Promise.all([
    db.select().from(schema.generationJobs).where(eq(schema.generationJobs.prepSpaceId, id)).orderBy(desc(schema.generationJobs.createdAt)).limit(1),
    computeReadiness(id),
    db.select({ id: schema.documents.id }).from(schema.documents).where(eq(schema.documents.prepSpaceId, id)),
  ]);
  const topicIds = readiness.topics.map((t) => t.id);
  const mustKnow = topicIds.length
    ? await db.select().from(schema.keyPoints).where(inArray(schema.keyPoints.topicId, topicIds)).orderBy(desc(schema.keyPoints.importance)).limit(40)
    : [];
  const sources = await getSourceMap(id);
  const topicName = new Map(readiness.topics.map((t) => [t.id, t.name]));
  // spread the must-know list across topics
  const seen = new Map<string, number>();
  const must = mustKnow.filter((k) => {
    const n = seen.get(k.topicId) ?? 0;
    seen.set(k.topicId, n + 1);
    return k.importance >= 4 && n < 2;
  }).slice(0, 8);
  const busy = job && (job.status === "queued" || job.status === "running");
  const due = readiness.topics.reduce((n, t) => n + t.cards.due, 0);
  const totalCards = readiness.topics.reduce((n, t) => n + t.cards.total, 0);
  const hasKit = readiness.topics.length > 0;
  const mockWord = space.goalType === "exam" ? "exam" : space.goalType === "interview" ? "interview" : "test";

  return (
    <div className="space-y-6">
      {job && (busy || job.status === "failed") && <JobProgress initial={job} spaceId={id} />}

      {!hasKit && !busy && job?.status !== "failed" && (
        <EmptyState
          icon={<Sparkles className="size-6" />}
          title="Build your study kit"
          body={docs.length ? "Your material is uploaded. Generate the topic map, breakdowns and flashcards." : "Add material for the best results, or build the essentials from your goal alone."}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <GenerateButton spaceId={id} label="Build study kit" />
              <Link href={`/prep/${id}/material`} className="rounded-full px-5 py-2.5 font-semibold text-violet hover:bg-violet-soft">
                Add material
              </Link>
            </div>
          }
        />
      )}

      {hasKit && (
        <>
          <div className="grid gap-4 lg:grid-cols-[1fr_300px] [&>*]:min-w-0">
            <Panel>
              <h2 className="text-lg font-bold">What this covers</h2>
              <p className="prose-study mt-2 text-ink-soft">{space.overview}</p>
            </Panel>
            <Panel className="flex items-center gap-5">
              <Ring value={readiness.overall} size={96} />
              <div>
                <p className="text-lg font-bold">Readiness</p>
                <p className="text-sm text-muted">
                  {readiness.overall === null ? "Review cards, take a quiz or a mock to see how ready you are." : "Based on your flashcards, quizzes and mocks."}
                </p>
              </div>
            </Panel>
          </div>

          <section className="grid gap-3 sm:grid-cols-3" aria-label="Practice">
            <ActionTile href={`/prep/${id}/flashcards`} icon={<Layers className="size-5" />} tone="bg-amber" title="Review flashcards" sub={due ? `${due} due now · ${totalCards} total` : `All caught up · ${totalCards} cards`} />
            <ActionTile href={`/prep/${id}/quiz`} icon={<ListChecks className="size-5" />} tone="bg-sky" title="Take a quiz" sub="Graded instantly, with explanations" />
            <ActionTile href={`/prep/${id}/mock`} icon={<MessagesSquare className="size-5" />} tone="bg-violet" title={`Mock ${mockWord}`} sub="Follow-ups, scores and model answers" />
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <section>
              <SectionTitle action={<Link href={`/prep/${id}/learn`} className="text-sm font-semibold text-violet hover:underline">Open breakdowns</Link>}>Topic map</SectionTitle>
              <Panel className="p-2 sm:p-2">
                <ul>
                  {readiness.topics.map((t) => (
                    <li key={t.id}>
                      <Link href={`/prep/${id}/learn#t-${t.id}`} className="flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-panel-soft">
                        <span className={cn("size-2.5 shrink-0 rounded-full", t.priority <= 2 ? "bg-coral" : t.priority === 3 ? "bg-amber" : "bg-sky")} title={`Priority ${t.priority}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{t.name}</span>
                          <Progress value={(t.readiness ?? 0) * 100} className="mt-1.5 h-1.5" tone={t.readiness !== null && t.readiness < 0.5 ? "coral" : "violet"} />
                        </span>
                        <span className="w-12 text-right text-sm font-bold text-muted">{t.readiness === null ? "—" : `${Math.round(t.readiness * 100)}%`}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </Panel>
              <p className="mt-2 flex flex-wrap gap-3 px-2 text-xs text-muted">
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-coral" /> High priority</span>
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-amber" /> Medium</span>
                <span className="flex items-center gap-1"><span className="size-2 rounded-full bg-sky" /> Lower</span>
              </p>
            </section>
            <section>
              <SectionTitle>Must know</SectionTitle>
              <Panel>
                <ol className="space-y-4">
                  {must.map((k, i) => (
                    <li key={k.id} className="flex gap-3">
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-violet-soft text-xs font-bold text-violet">{i + 1}</span>
                      <div className="min-w-0">
                        <p className="leading-snug"><Inline text={k.content} /></p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span>{topicName.get(k.topicId)}</span>
                          <Sources sources={k.sourceChunkIds.map((s) => sources.get(s))} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </Panel>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

function ActionTile({ href, icon, tone, title, sub }: { href: string; icon: React.ReactNode; tone: string; title: string; sub: string }) {
  return (
    <Link href={href} className="flex items-center gap-4 rounded-[24px] bg-panel p-4 shadow-soft transition hover:-translate-y-0.5">
      <span className={cn("grid size-12 shrink-0 place-items-center rounded-full text-white", tone)}>{icon}</span>
      <span className="min-w-0">
        <span className="block font-bold">{title}</span>
        <span className="block truncate text-sm text-muted">{sub}</span>
      </span>
    </Link>
  );
}
