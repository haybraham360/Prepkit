import {
  pgTable,
  text,
  integer,
  timestamp,
  jsonb,
  real,
  boolean,
  primaryKey,
  index,
  uuid,
} from "drizzle-orm/pg-core";

const id = () => uuid("id").primaryKey().defaultRandom();
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

/** An anonymous workspace (one per browser). There are no accounts or passwords. */
export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull().default(""),
  createdAt: createdAt(),
});

export const sessions = pgTable("sessions", {
  id: text("id").primaryKey(), // sha256 of the workspace cookie token
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

/**
 * One-time codes for opening this workspace in another browser. Only a hash of the code is
 * stored; a code is deleted the moment it is redeemed, and expires after a few minutes.
 */
export const transferCodes = pgTable(
  "transfer_codes",
  {
    id: text("id").primaryKey(), // sha256 of the normalised code
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("transfer_codes_user_idx").on(t.userId)],
);

export type GoalType = "interview" | "exam" | "general";

export type PrepContext = {
  // interview
  role?: string;
  seniority?: string;
  company?: string;
  interviewType?: "technical" | "behavioral" | "system_design" | "mixed";
  // exam
  subject?: string;
  level?: string;
  examFormat?: "mcq" | "short_answer" | "essay" | "mixed";
  durationMinutes?: number;
  // shared
  date?: string; // ISO date (yyyy-mm-dd)
  notes?: string;
};

export const prepSpaces = pgTable(
  "prep_spaces",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    goalType: text("goal_type").$type<GoalType>().notNull(),
    context: jsonb("context_json").$type<PrepContext>().notNull().default({}),
    status: text("status").$type<"draft" | "generating" | "ready" | "failed">().notNull().default("draft"),
    overview: text("overview"),
    color: text("color").notNull().default("violet"),
    createdAt: createdAt(),
  },
  (t) => [index("prep_spaces_user_idx").on(t.userId)],
);

export const documents = pgTable(
  "documents",
  {
    id: id(),
    prepSpaceId: uuid("prep_space_id")
      .notNull()
      .references(() => prepSpaces.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    fileType: text("file_type").notNull(), // pdf | docx | txt | md | paste
    storagePath: text("storage_path"),
    sizeBytes: integer("size_bytes").notNull().default(0),
    status: text("status").$type<"uploaded" | "processing" | "ready" | "failed">().notNull().default("uploaded"),
    error: text("error"),
    pageCount: integer("page_count"),
    createdAt: createdAt(),
  },
  (t) => [index("documents_space_idx").on(t.prepSpaceId)],
);

export const chunks = pgTable(
  "chunks",
  {
    id: id(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    prepSpaceId: uuid("prep_space_id")
      .notNull()
      .references(() => prepSpaces.id, { onDelete: "cascade" }),
    ordinal: integer("ordinal").notNull(),
    content: text("content").notNull(),
    page: integer("page"),
    section: text("section"),
    tokenCount: integer("token_count").notNull(),
  },
  (t) => [index("chunks_space_idx").on(t.prepSpaceId), index("chunks_doc_idx").on(t.documentId)],
);

export const topics = pgTable(
  "topics",
  {
    id: id(),
    prepSpaceId: uuid("prep_space_id")
      .notNull()
      .references(() => prepSpaces.id, { onDelete: "cascade" }),
    parentTopicId: uuid("parent_topic_id"),
    name: text("name").notNull(),
    summary: text("summary").notNull().default(""),
    explanation: text("explanation").notNull().default(""),
    pitfalls: jsonb("pitfalls").$type<string[]>().notNull().default([]),
    examples: jsonb("examples").$type<string[]>().notNull().default([]),
    priority: integer("priority").notNull().default(3), // 1 (highest) .. 5
    position: integer("position").notNull().default(0),
    isGeneral: boolean("is_general").notNull().default(false),
  },
  (t) => [index("topics_space_idx").on(t.prepSpaceId)],
);

export const topicChunks = pgTable(
  "topic_chunks",
  {
    topicId: uuid("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    chunkId: uuid("chunk_id")
      .notNull()
      .references(() => chunks.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.topicId, t.chunkId] })],
);

export const keyPoints = pgTable(
  "key_points",
  {
    id: id(),
    topicId: uuid("topic_id")
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    prepSpaceId: uuid("prep_space_id")
      .notNull()
      .references(() => prepSpaces.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    importance: integer("importance").notNull().default(3), // 1..5, 5 = must know
    sourceChunkIds: jsonb("source_chunk_ids").$type<string[]>().notNull().default([]),
  },
  (t) => [index("key_points_space_idx").on(t.prepSpaceId)],
);

export type CardType = "qa" | "term" | "cloze" | "code";

export const flashcards = pgTable(
  "flashcards",
  {
    id: id(),
    prepSpaceId: uuid("prep_space_id")
      .notNull()
      .references(() => prepSpaces.id, { onDelete: "cascade" }),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    type: text("type").$type<CardType>().notNull(),
    front: text("front").notNull(),
    back: text("back").notNull(),
    difficulty: text("difficulty").$type<"easy" | "medium" | "hard">().notNull().default("medium"),
    sourceChunkIds: jsonb("source_chunk_ids").$type<string[]>().notNull().default([]),
    isUserCreated: boolean("is_user_created").notNull().default(false),
    // FSRS scheduling state (one learner per card: cards belong to a single user's prep space)
    fsrsState: jsonb("fsrs_state_json").$type<Record<string, unknown> | null>(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [index("flashcards_space_due_idx").on(t.prepSpaceId, t.dueAt)],
);

export const cardReviews = pgTable(
  "card_reviews",
  {
    id: id(),
    flashcardId: uuid("flashcard_id")
      .notNull()
      .references(() => flashcards.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(), // 1 again, 2 hard, 3 good, 4 easy
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }).notNull().defaultNow(),
    nextDueAt: timestamp("next_due_at", { withTimezone: true }).notNull(),
  },
  (t) => [index("card_reviews_card_idx").on(t.flashcardId)],
);

export type QuizConfig = {
  topicIds: string[];
  count: number;
  difficulty: "easy" | "medium" | "hard" | "mixed";
  types: QuestionType[];
  timeLimitMinutes?: number | null;
};

export type QuestionType = "mcq" | "true_false" | "short_answer" | "fill_blank";

export const quizzes = pgTable("quizzes", {
  id: id(),
  prepSpaceId: uuid("prep_space_id")
    .notNull()
    .references(() => prepSpaces.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  config: jsonb("config_json").$type<QuizConfig>().notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  score: real("score"), // 0..1
  createdAt: createdAt(),
});

export type Rubric = { criterion: string; points: number }[];

export const questions = pgTable(
  "questions",
  {
    id: id(),
    quizId: uuid("quiz_id").references(() => quizzes.id, { onDelete: "cascade" }),
    prepSpaceId: uuid("prep_space_id")
      .notNull()
      .references(() => prepSpaces.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
    type: text("type").$type<QuestionType>().notNull(),
    prompt: text("prompt").notNull(),
    options: jsonb("options_json").$type<string[] | null>(),
    correctAnswer: text("correct_answer").notNull(),
    explanation: text("explanation").notNull().default(""),
    modelAnswer: text("model_answer").notNull().default(""),
    rubric: jsonb("rubric_json").$type<Rubric>().notNull().default([]),
    marks: integer("marks").notNull().default(1),
    topicId: uuid("topic_id").references(() => topics.id, { onDelete: "set null" }),
    sourceChunkIds: jsonb("source_chunk_ids").$type<string[]>().notNull().default([]),
  },
  (t) => [index("questions_quiz_idx").on(t.quizId)],
);

export type AttemptFeedback = {
  verdict: "correct" | "partial" | "incorrect";
  explanation: string;
  missing?: string[];
  criteria?: { criterion: string; awarded: number; max: number; reason: string }[];
};

export const attempts = pgTable(
  "attempts",
  {
    id: id(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    answer: text("answer").notNull(),
    score: real("score").notNull(), // 0..1
    feedback: jsonb("feedback_json").$type<AttemptFeedback>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("attempts_question_idx").on(t.questionId)],
);

export type MockConfig = {
  subtype: "technical" | "behavioral" | "system_design" | "mixed" | "oral_exam";
  questionCount: number;
  feedbackMode: "each" | "end";
  topicIds?: string[];
};

export type MockFeedback = {
  topicId: string | null;
  topicName: string;
  question: string;
  scores: { dimension: string; score: number; reason: string }[];
  overall: number; // 1..5
  didWell: string[];
  missing: string[];
  modelAnswer: string;
  talkingPoints: string[];
  isGeneral: boolean;
};

export type MockReport = {
  overallScore: number; // 1..5
  summary: string;
  strengths: string[];
  weakTopics: { name: string; reason: string }[];
  nextSteps: string[];
  dimensionAverages: { dimension: string; score: number }[];
};

export const mockSessions = pgTable(
  "mock_sessions",
  {
    id: id(),
    prepSpaceId: uuid("prep_space_id")
      .notNull()
      .references(() => prepSpaces.id, { onDelete: "cascade" }),
    mode: text("mode").$type<"interview" | "exam">().notNull(),
    config: jsonb("config_json").$type<MockConfig>().notNull(),
    status: text("status").$type<"active" | "completed">().notNull().default("active"),
    overallScore: real("overall_score"),
    report: jsonb("report_json").$type<MockReport | null>(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [index("mock_sessions_space_idx").on(t.prepSpaceId)],
);

export type MockMessageMeta = {
  questionIndex?: number; // 1-based index of the main question being asked/answered
  isFollowUp?: boolean;
  topicId?: string | null;
  topicName?: string;
  feedback?: MockFeedback;
};

export const mockMessages = pgTable(
  "mock_messages",
  {
    id: id(),
    mockSessionId: uuid("mock_session_id")
      .notNull()
      .references(() => mockSessions.id, { onDelete: "cascade" }),
    role: text("role").$type<"interviewer" | "candidate" | "system">().notNull(),
    content: text("content").notNull(),
    meta: jsonb("meta_json").$type<MockMessageMeta>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("mock_messages_session_idx").on(t.mockSessionId)],
);

export const generationJobs = pgTable(
  "generation_jobs",
  {
    id: id(),
    prepSpaceId: uuid("prep_space_id")
      .notNull()
      .references(() => prepSpaces.id, { onDelete: "cascade" }),
    kind: text("kind").$type<"build_kit">().notNull(),
    status: text("status").$type<"queued" | "running" | "succeeded" | "failed">().notNull().default("queued"),
    progress: integer("progress").notNull().default(0), // 0..100
    stage: text("stage").notNull().default("Queued"),
    error: text("error"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("jobs_space_idx").on(t.prepSpaceId)],
);

export const aiUsage = pgTable(
  "ai_usage",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [index("ai_usage_user_idx").on(t.userId, t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type PrepSpace = typeof prepSpaces.$inferSelect;
export type Document = typeof documents.$inferSelect;
export type Chunk = typeof chunks.$inferSelect;
export type Topic = typeof topics.$inferSelect;
export type KeyPoint = typeof keyPoints.$inferSelect;
export type Flashcard = typeof flashcards.$inferSelect;
export type Quiz = typeof quizzes.$inferSelect;
export type Question = typeof questions.$inferSelect;
export type Attempt = typeof attempts.$inferSelect;
export type MockSession = typeof mockSessions.$inferSelect;
export type MockMessage = typeof mockMessages.$inferSelect;
export type GenerationJob = typeof generationJobs.$inferSelect;
