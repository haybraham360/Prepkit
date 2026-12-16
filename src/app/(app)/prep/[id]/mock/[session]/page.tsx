import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth/session";
import { getOwnedMockSession } from "@/lib/data/access";
import { getDb, schema } from "@/lib/db";
import { MockChat } from "./chat";

export default async function MockSessionPage(props: PageProps<"/prep/[id]/mock/[session]">) {
  const user = await requireUser();
  const { id, session: sessionId } = await props.params;
  const row = await getOwnedMockSession(user.id, sessionId);
  if (!row || row.space.id !== id) notFound();
  const db = await getDb();
  const msgs = await db.select().from(schema.mockMessages).where(eq(schema.mockMessages.mockSessionId, sessionId)).orderBy(asc(schema.mockMessages.createdAt));
  return (
    <MockChat
      spaceId={id}
      sessionId={sessionId}
      exam={row.session.mode === "exam"}
      config={row.session.config}
      status={row.session.status}
      report={row.session.report}
      initialMessages={msgs.map((m) => ({ id: m.id, role: m.role, content: m.content, meta: m.meta }))}
      candidateName={user.name}
    />
  );
}
