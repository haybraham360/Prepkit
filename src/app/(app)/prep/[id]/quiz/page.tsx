import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { getOwnedSpace } from "@/lib/data/access";
import { getDb, schema } from "@/lib/db";
import { EmptyState, LinkButton, Panel, SectionTitle } from "@/components/ui";
import { formatDate, pct } from "@/lib/utils";
import { QuizConfigurator } from "./configurator";

export default async function QuizPage(props: PageProps<"/prep/[id]/quiz">) {
  const user = await requireUser();
  const { id } = await props.params;
  const { topic } = await props.searchParams;
  const space = await getOwnedSpace(user.id, id);
  if (!space) notFound();
  const db = await getDb();
  const [topics, quizzes] = await Promise.all([
    db.select({ id: schema.topics.id, name: schema.topics.name }).from(schema.topics).where(eq(schema.topics.prepSpaceId, id)).orderBy(asc(schema.topics.priority), asc(schema.topics.position)),
    db.select().from(schema.quizzes).where(eq(schema.quizzes.prepSpaceId, id)).orderBy(desc(schema.quizzes.createdAt)).limit(20),
  ]);
  if (!topics.length) {
    return <EmptyState title="No topics yet" body="Build your study kit first, then quiz yourself on any topic." action={<LinkButton href={`/prep/${id}`}>Go to overview</LinkButton>} />;
  }
  const defaultTypes =
    space.goalType === "exam" && space.context.examFormat === "mcq"
      ? ["mcq", "true_false"]
      : space.goalType === "exam" && space.context.examFormat === "short_answer"
        ? ["short_answer", "fill_blank"]
        : ["mcq", "short_answer", "true_false"];
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px] [&>*]:min-w-0">
      <QuizConfigurator spaceId={id} topics={topics} initialTopic={typeof topic === "string" ? topic : null} defaultTypes={defaultTypes} />
      <section>
        <SectionTitle>Past quizzes</SectionTitle>
        {quizzes.length ? (
          <ul className="space-y-2">
            {quizzes.map((q) => (
              <li key={q.id}>
                <Link href={`/prep/${id}/quiz/${q.id}`} className="flex items-center gap-3 rounded-[22px] bg-panel p-4 shadow-soft hover:-translate-y-0.5 transition">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-sky-soft text-sm font-bold text-sky">{q.score === null ? "…" : pct(q.score)}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{q.title}</span>
                    <span className="text-sm text-muted">{q.completedAt ? `Finished ${formatDate(q.completedAt)}` : "In progress"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Panel className="text-sm text-muted">Your results will show up here.</Panel>
        )}
      </section>
    </div>
  );
}
