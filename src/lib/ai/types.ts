import type {
  CardType,
  GoalType,
  MockConfig,
  MockFeedback,
  MockReport,
  PrepContext,
  QuestionType,
  QuizConfig,
  Rubric,
  AttemptFeedback,
} from "@/lib/db/schema";

export type SpaceInfo = { title: string; goalType: GoalType; context: PrepContext };

export type ChunkInput = {
  id: string;
  content: string;
  fileName: string;
  page: number | null;
  section: string | null;
};

export type TopicDraft = {
  name: string;
  summary: string;
  priority: number; // 1 (highest) .. 5
  chunkIds: string[];
  isGeneral: boolean;
};

export type BreakdownDraft = {
  summary: string;
  explanation: string;
  keyPoints: { content: string; importance: number; sourceIds: string[] }[];
  pitfalls: string[];
  examples: string[];
};

export type CardDraft = {
  type: CardType;
  front: string;
  back: string;
  difficulty: "easy" | "medium" | "hard";
  sourceIds: string[];
};

export type TopicMaterial = {
  id: string;
  name: string;
  summary: string;
  isGeneral: boolean;
  keyPoints: string[];
  chunks: ChunkInput[];
};

export type QuestionDraft = {
  type: QuestionType;
  prompt: string;
  options: string[] | null;
  correctAnswer: string;
  explanation: string;
  modelAnswer: string;
  rubric: Rubric;
  marks: number;
  topicId: string | null;
  sourceIds: string[];
};

export type GradeInput = {
  type: QuestionType;
  prompt: string;
  options: string[] | null;
  correctAnswer: string;
  modelAnswer: string;
  rubric: Rubric;
  answer: string;
};

export type GradeResult = { score: number; feedback: AttemptFeedback };

export type TranscriptTurn = { role: "interviewer" | "candidate"; content: string };

export type InterviewerInput = {
  space: SpaceInfo;
  config: MockConfig;
  transcript: TranscriptTurn[];
  /** What the interviewer must do on this turn. */
  directive:
    | { kind: "open"; topic: TopicMaterial | null; questionIndex: number }
    | { kind: "next"; topic: TopicMaterial | null; questionIndex: number }
    | { kind: "follow_up"; focus: string; topic: TopicMaterial | null }
    | { kind: "close" };
  coveredTopics: string[];
};

export type MockGradeInput = {
  space: SpaceInfo;
  config: MockConfig;
  topic: TopicMaterial | null;
  question: string;
  /** Candidate answer, including any follow-up exchange for the same question. */
  exchange: TranscriptTurn[];
  alreadyFollowedUp: boolean;
};

export type MockGradeResult = {
  feedback: MockFeedback;
  followUp: { needed: boolean; focus: string };
};

export type ReportInput = { space: SpaceInfo; config: MockConfig; feedback: MockFeedback[] };

export type GenContext = { userId: string };

export interface Generator {
  readonly name: "claude" | "offline";
  topics(ctx: GenContext, space: SpaceInfo, chunks: ChunkInput[]): Promise<TopicDraft[]>;
  breakdown(ctx: GenContext, space: SpaceInfo, topic: TopicDraft, chunks: ChunkInput[]): Promise<BreakdownDraft>;
  overview(ctx: GenContext, space: SpaceInfo, topics: { name: string; summary: string }[], chunks: ChunkInput[]): Promise<string>;
  flashcards(ctx: GenContext, space: SpaceInfo, topic: TopicMaterial, count: number): Promise<CardDraft[]>;
  quiz(ctx: GenContext, space: SpaceInfo, topics: TopicMaterial[], config: QuizConfig): Promise<QuestionDraft[]>;
  grade(ctx: GenContext, space: SpaceInfo, input: GradeInput): Promise<GradeResult>;
  interviewer(ctx: GenContext, input: InterviewerInput): AsyncIterable<string>;
  gradeMockAnswer(ctx: GenContext, input: MockGradeInput): Promise<MockGradeResult>;
  report(ctx: GenContext, input: ReportInput): Promise<MockReport>;
}
