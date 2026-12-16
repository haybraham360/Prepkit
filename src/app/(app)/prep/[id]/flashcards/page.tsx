import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { getOwnedSpace } from "@/lib/data/access";
import { getDb, schema } from "@/lib/db";
import { EmptyState, LinkButton } from "@/components/ui";
import { FlashcardsView } from "./view";

export default async function FlashcardsPage(props: PageProps<"/prep/[id]/flashcards">) {
  const user = await requireUser();
  const { id } = await props.params;
  const { topic } = await props.searchParams;
  const space = await getOwnedSpace(user.id, id);
  if (!space) notFound();
  const db = await getDb();
  const [topics, cards] = await Promise.all([
    db.select({ id: schema.topics.id, name: schema.topics.name }).from(schema.topics).where(eq(schema.topics.prepSpaceId, id)).orderBy(asc(schema.topics.priority), asc(schema.topics.position)),
    db.select().from(schema.flashcards).where(eq(schema.flashcards.prepSpaceId, id)).orderBy(asc(schema.flashcards.createdAt)),
  ]);
  if (!cards.length && !topics.length) {
    return <EmptyState title="No flashcards yet" body="Build your study kit and flashcards appear here." action={<LinkButton href={`/prep/${id}`}>Go to overview</LinkButton>} />;
  }
  const now = Date.now();
  return (
    <FlashcardsView
      spaceId={id}
      topics={topics}
      initialTopic={typeof topic === "string" ? topic : null}
      cards={cards.map((c) => ({
        id: c.id,
        front: c.front,
        back: c.back,
        type: c.type,
        topicId: c.topicId,
        isUserCreated: c.isUserCreated,
        due: c.dueAt.getTime() <= now,
        dueAt: c.dueAt.toISOString(),
        isNew: !c.fsrsState,
      }))}
    />
  );
}
