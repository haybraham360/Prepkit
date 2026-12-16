import { randomUUID } from "node:crypto";
import { getDb, schema } from "@/lib/db";
import { saveUpload } from "@/lib/storage";
import { queueBuildKit, runBuildKit } from "@/lib/kit/pipeline";
import { BIOLOGY_NOTES, FRONTEND_NOTES } from "@/lib/offline/packs";

const inDays = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/**
 * Add the two sample Prep Spaces ("Frontend Developer Interview" and "Biology Exam")
 * to a workspace and build their kits, so the app can be demoed immediately.
 */
export async function addSampleSpaces(userId: string) {
  const db = await getDb();
  const samples = [
    {
      title: "Frontend Developer Interview",
      goalType: "interview" as const,
      color: "violet",
      context: { role: "Frontend Developer", seniority: "Mid-level", company: "Acme", interviewType: "technical" as const, date: inDays(9) },
      doc: { name: "react-notes.md", text: FRONTEND_NOTES },
    },
    {
      title: "Biology Exam",
      goalType: "exam" as const,
      color: "mint",
      context: { subject: "Biology", level: "GCSE", examFormat: "mixed" as const, durationMinutes: 90, date: inDays(16) },
      doc: { name: "biology-revision.md", text: BIOLOGY_NOTES },
    },
  ];
  const jobs: { jobId: string; spaceId: string }[] = [];
  for (const s of samples) {
    const [space] = await db
      .insert(schema.prepSpaces)
      .values({ userId, title: s.title, goalType: s.goalType, context: s.context, color: s.color })
      .returning();
    const docId = randomUUID();
    const bytes = new TextEncoder().encode(s.doc.text);
    const storagePath = await saveUpload(space.id, docId, s.doc.name, bytes);
    await db
      .insert(schema.documents)
      .values({ id: docId, prepSpaceId: space.id, fileName: s.doc.name, fileType: "md", storagePath, sizeBytes: bytes.length });
    const { job } = await queueBuildKit(space.id);
    jobs.push({ jobId: job.id, spaceId: space.id });
  }
  return jobs;
}

export async function addSampleSpacesAndBuild(userId: string) {
  const jobs = await addSampleSpaces(userId);
  await Promise.all(jobs.map((j) => runBuildKit(j.jobId, userId)));
}
