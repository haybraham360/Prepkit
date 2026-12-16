import { describe, expect, it } from "vitest";
import { CardInputSchema, CreatePrepSchema, MockConfigSchema, QuizConfigSchema } from "./validation";

describe("CreatePrepSchema", () => {
  it("trims and drops empty optional fields", () => {
    const r = CreatePrepSchema.parse({
      title: "  Biology final  ",
      goalType: "exam",
      context: { subject: " ", date: "", durationMinutes: "90" },
    });
    expect(r.title).toBe("Biology final");
    expect(r.context).toEqual({ subject: undefined, date: undefined, durationMinutes: 90 });
  });

  it("rejects short titles, unknown goals and bad dates", () => {
    expect(CreatePrepSchema.safeParse({ title: "x", goalType: "exam" }).success).toBe(false);
    expect(CreatePrepSchema.safeParse({ title: "Valid", goalType: "party" }).success).toBe(false);
    expect(CreatePrepSchema.safeParse({ title: "Valid", goalType: "exam", context: { date: "03/02/2026" } }).success).toBe(false);
  });
});

describe("QuizConfigSchema", () => {
  it("fills defaults", () => {
    expect(QuizConfigSchema.parse({})).toEqual({ topicIds: [], count: 10, difficulty: "mixed", types: ["mcq", "short_answer"] });
  });

  it("bounds the count and needs at least one type", () => {
    expect(QuizConfigSchema.safeParse({ count: 2 }).success).toBe(false);
    expect(QuizConfigSchema.safeParse({ count: 31 }).success).toBe(false);
    expect(QuizConfigSchema.safeParse({ types: [] }).success).toBe(false);
    expect(QuizConfigSchema.safeParse({ topicIds: ["not-a-uuid"] }).success).toBe(false);
  });
});

describe("MockConfigSchema / CardInputSchema", () => {
  it("defaults mock settings", () => {
    expect(MockConfigSchema.parse({ subtype: "behavioral" })).toEqual({ subtype: "behavioral", questionCount: 10, feedbackMode: "each" });
  });

  it("requires both sides of a card", () => {
    expect(CardInputSchema.safeParse({ front: "Q", back: "  " }).success).toBe(false);
    expect(CardInputSchema.parse({ front: "Q", back: "A" }).type).toBe("qa");
  });
});
