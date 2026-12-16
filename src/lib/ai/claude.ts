import type { MockFeedback, MockReport } from "@/lib/db/schema";
import { generateStructured, streamText } from "./client";
import type { Generator } from "./types";
import { TopicsSchema, topicsPrompt, toTopicDrafts } from "./prompts/topics";
import { BreakdownSchema, OverviewSchema, breakdownPrompt, overviewPrompt, toBreakdown } from "./prompts/breakdown";
import { FlashcardsSchema, flashcardsPrompt, toCards } from "./prompts/flashcards";
import { QuizSchema, quizPrompt, toQuestions } from "./prompts/quiz";
import { GradeSchema, MockGradeSchema, ReportSchema, gradePrompt, mockGradePrompt, reportPrompt } from "./prompts/grader";
import { interviewerRequest } from "./prompts/interviewer";
import { dimensionAverages } from "./util";

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export const claudeGenerator: Generator = {
  name: "claude",

  async topics(ctx, space, chunks) {
    const p = topicsPrompt(space, chunks);
    const out = await generateStructured({ userId: ctx.userId, kind: "topics", tier: "smart", schema: TopicsSchema, ...p });
    const drafts = toTopicDrafts(out, p.resolve);
    if (!drafts.length) throw new Error("No topics could be identified in this material.");
    return drafts;
  },

  async breakdown(ctx, space, topic, chunks) {
    const p = breakdownPrompt(space, topic, chunks);
    const out = await generateStructured({ userId: ctx.userId, kind: "breakdown", tier: "fast", schema: BreakdownSchema, ...p });
    return toBreakdown(out, p.resolve);
  },

  async overview(ctx, space, topics) {
    const p = overviewPrompt(space, topics);
    const out = await generateStructured({ userId: ctx.userId, kind: "overview", tier: "fast", schema: OverviewSchema, ...p });
    return out.overview.trim();
  },

  async flashcards(ctx, space, topic, count) {
    const p = flashcardsPrompt(space, topic, count);
    const out = await generateStructured({ userId: ctx.userId, kind: "flashcards", tier: "fast", schema: FlashcardsSchema, ...p });
    return toCards(out, p.resolve);
  },

  async quiz(ctx, space, topics, config) {
    const p = quizPrompt(space, topics, config);
    const out = await generateStructured({ userId: ctx.userId, kind: "quiz", tier: "fast", schema: QuizSchema, ...p });
    return toQuestions(out, p.resolve, topics, config.types).slice(0, config.count);
  },

  async grade(ctx, space, input) {
    const p = gradePrompt(space, input);
    const out = await generateStructured({ userId: ctx.userId, kind: "grade", tier: "smart", schema: GradeSchema, effort: "low", ...p });
    const max = out.criteria.reduce((n, c) => n + Math.max(0, c.max), 0);
    const got = out.criteria.reduce((n, c) => n + clamp(c.awarded, 0, Math.max(0, c.max)), 0);
    const score = max > 0 ? got / max : out.verdict === "correct" ? 1 : out.verdict === "partial" ? 0.5 : 0;
    return {
      score: clamp(score, 0, 1),
      feedback: { verdict: out.verdict, explanation: out.explanation, missing: out.missing, criteria: out.criteria },
    };
  },

  async *interviewer(ctx, input) {
    const { system, messages } = interviewerRequest(input);
    yield* streamText({ userId: ctx.userId, kind: "interviewer", tier: "smart", system, messages, effort: "low" });
  },

  async gradeMockAnswer(ctx, input) {
    const p = mockGradePrompt(input);
    const out = await generateStructured({ userId: ctx.userId, kind: "mock_grade", tier: "smart", schema: MockGradeSchema, ...p });
    const scores = out.scores.map((s) => ({ ...s, score: clamp(Math.round(s.score), 1, 5) }));
    const overall = scores.length ? scores.reduce((n, s) => n + s.score, 0) / scores.length : 1;
    const feedback: MockFeedback = {
      topicId: input.topic?.id ?? null,
      topicName: input.topic?.name ?? "General",
      question: input.question,
      scores,
      overall: Math.round(overall * 10) / 10,
      didWell: out.did_well,
      missing: out.missing,
      modelAnswer: out.model_answer,
      talkingPoints: out.talking_points,
      isGeneral: !input.topic || input.topic.isGeneral,
    };
    return {
      feedback,
      followUp: { needed: !input.alreadyFollowedUp && out.follow_up_needed, focus: out.follow_up_focus },
    };
  },

  async report(ctx, input) {
    const p = reportPrompt(input);
    const out = await generateStructured({ userId: ctx.userId, kind: "report", tier: "smart", schema: ReportSchema, ...p });
    return {
      overallScore: clamp(Math.round(out.overall_score * 10) / 10, 1, 5),
      summary: out.summary,
      strengths: out.strengths,
      weakTopics: out.weak_topics,
      nextSteps: out.next_steps,
      dimensionAverages: dimensionAverages(input.feedback),
    } satisfies MockReport;
  },
};
