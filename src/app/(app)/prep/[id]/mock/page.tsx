import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { getOwnedSpace } from "@/lib/data/access";
import { getDb, schema } from "@/lib/db";
import { EmptyState, LinkButton, Panel, SectionTitle } from "@/components/ui";
import { formatDate } from "@/lib/utils";
import { MockStarter } from "./starter";

const SUBTYPE: Record<string, string> = {
  technical: "Technical",
  behavioral: "Behavioral",
  system_design: "System design",
  mixed: "Mixed",
  oral_exam: "Oral exam",
};

export default async function MockPage(props: PageProps<"/prep/[id]/mock">) {
  const user = await requireUser();
  const { id } = await props.params;
  const space = await getOwnedSpace(user.id, id);
  if (!space) notFound();
  const db = await getDb();
  const [topics, sessions] = await Promise.all([
    db.select({ id: schema.topics.id, name: schema.topics.name }).from(schema.topics).where(eq(schema.topics.prepSpaceId, id)).orderBy(asc(schema.topics.priority), asc(schema.topics.position)),
    db.select().from(schema.mockSessions).where(eq(schema.mockSessions.prepSpaceId, id)).orderBy(desc(schema.mockSessions.startedAt)).limit(20),
  ]);
  if (!topics.length) {
    return <EmptyState title="No topics yet" body="Build your study kit first so the interviewer knows what to ask." action={<LinkButton href={`/prep/${id}`}>Go to overview</LinkButton>} />;
  }
  const defaultSubtype = space.goalType === "interview" ? space.context.interviewType ?? "technical" : "oral_exam";
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px] [&>*]:min-w-0">
      <MockStarter spaceId={id} goalType={space.goalType} topics={topics} defaultSubtype={defaultSubtype} />
      <section>
        <SectionTitle>Past sessions</SectionTitle>
        {sessions.length ? (
          <ul className="space-y-2">
            {sessions.map((s) => (
              <li key={s.id}>
                <Link href={`/prep/${id}/mock/${s.id}`} className="flex items-center gap-3 rounded-[22px] bg-panel p-4 shadow-soft transition hover:-translate-y-0.5">
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-violet-soft text-sm font-bold text-violet">
                    {s.status === "completed" && s.overallScore ? s.overallScore.toFixed(1) : "…"}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">
                      {SUBTYPE[s.config.subtype]} · {s.config.questionCount} questions
                    </span>
                    <span className="text-sm text-muted">{s.status === "completed" ? `Finished ${formatDate(s.startedAt)}` : "In progress — resume"}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Panel className="text-sm text-muted">Your sessions and reports will appear here.</Panel>
        )}
      </section>
    </div>
  );
}
