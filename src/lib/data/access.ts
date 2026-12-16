import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { HttpError } from "@/lib/auth/session";

/**
 * Every read/write of user data goes through these helpers, which check that the
 * row belongs to the signed-in user (the app-level equivalent of row-level security).
 */

export async function getOwnedSpace(userId: string, spaceId: string) {
  if (!isUuid(spaceId)) return null;
  const db = await getDb();
  const [space] = await db
    .select()
    .from(schema.prepSpaces)
    .where(and(eq(schema.prepSpaces.id, spaceId), eq(schema.prepSpaces.userId, userId)))
    .limit(1);
  return space ?? null;
}

export async function requireOwnedSpace(userId: string, spaceId: string) {
  const space = await getOwnedSpace(userId, spaceId);
  if (!space) throw new HttpError(404, "Prep Space not found");
  return space;
}

export async function requireOwnedFlashcard(userId: string, cardId: string) {
  if (!isUuid(cardId)) throw new HttpError(404, "Card not found");
  const db = await getDb();
  const [row] = await db
    .select({ card: schema.flashcards })
    .from(schema.flashcards)
    .innerJoin(schema.prepSpaces, eq(schema.prepSpaces.id, schema.flashcards.prepSpaceId))
    .where(and(eq(schema.flashcards.id, cardId), eq(schema.prepSpaces.userId, userId)))
    .limit(1);
  if (!row) throw new HttpError(404, "Card not found");
  return row.card;
}

export async function requireOwnedQuestion(userId: string, questionId: string) {
  if (!isUuid(questionId)) throw new HttpError(404, "Question not found");
  const db = await getDb();
  const [row] = await db
    .select({ question: schema.questions, space: schema.prepSpaces })
    .from(schema.questions)
    .innerJoin(schema.prepSpaces, eq(schema.prepSpaces.id, schema.questions.prepSpaceId))
    .where(and(eq(schema.questions.id, questionId), eq(schema.prepSpaces.userId, userId)))
    .limit(1);
  if (!row) throw new HttpError(404, "Question not found");
  return row;
}

export async function getOwnedMockSession(userId: string, sessionId: string) {
  if (!isUuid(sessionId)) return null;
  const db = await getDb();
  const [row] = await db
    .select({ session: schema.mockSessions, space: schema.prepSpaces })
    .from(schema.mockSessions)
    .innerJoin(schema.prepSpaces, eq(schema.prepSpaces.id, schema.mockSessions.prepSpaceId))
    .where(and(eq(schema.mockSessions.id, sessionId), eq(schema.prepSpaces.userId, userId)))
    .limit(1);
  return row ?? null;
}

export async function requireOwnedMockSession(userId: string, sessionId: string) {
  const row = await getOwnedMockSession(userId, sessionId);
  if (!row) throw new HttpError(404, "Session not found");
  return row;
}

export async function getOwnedQuiz(userId: string, quizId: string) {
  if (!isUuid(quizId)) return null;
  const db = await getDb();
  const [row] = await db
    .select({ quiz: schema.quizzes, space: schema.prepSpaces })
    .from(schema.quizzes)
    .innerJoin(schema.prepSpaces, eq(schema.prepSpaces.id, schema.quizzes.prepSpaceId))
    .where(and(eq(schema.quizzes.id, quizId), eq(schema.prepSpaces.userId, userId)))
    .limit(1);
  return row ?? null;
}

export function isUuid(s: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}
