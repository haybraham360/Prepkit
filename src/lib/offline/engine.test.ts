import { describe, expect, it } from "vitest";
import type { ChunkInput, TopicMaterial } from "@/lib/ai/types";
import type { MockFeedback } from "@/lib/db/schema";
import {
  offlineBreakdown,
  offlineFlashcards,
  offlineGrade,
  offlineMockGrade,
  offlineQuiz,
  offlineReport,
  offlineTopics,
} from "./engine";

const chunk = (id: string, content: string, section: string | null = null): ChunkInput => ({
  id,
  content,
  fileName: "notes.md",
  page: null,
  section,
});

const REACT = [
  "React uses a virtual DOM to reconcile changes efficiently between renders.",
  "Hooks such as useState and useEffect manage state and side effects in function components.",
  "**useEffect** — runs after render; its dependency array controls when it re-runs.",
  "**useMemo** — caches the result of an expensive calculation between renders.",
  "**useCallback** — returns a memoized callback that only changes when its dependencies change.",
  "**useRef** — holds a mutable value that does not trigger a re-render when it changes.",
  "Avoid calling hooks inside loops or conditions, because React relies on call order.",
  "For example, a search box can debounce input before fetching results.",
].join("\n");

const JS = [
  "The event loop processes the call stack, then microtasks such as promises, then macrotasks like setTimeout.",
  "**Closure** — a function that remembers the variables from the scope where it was created.",
  "**Promise** — an object representing a value that may be available now, later or never.",
  "Hoisting moves declarations to the top of their scope before code runs.",
].join("\n");

const topic = (id: string, name: string, text: string): TopicMaterial => ({
  id,
  name,
  summary: "",
  isGeneral: false,
  keyPoints: text.split("\n").slice(0, 3),
  chunks: [chunk(`${id}-c1`, text, name)],
});

const reactTopic = topic("t-react", "React", REACT);
const jsTopic = topic("t-js", "JavaScript", JS);

describe("offlineTopics", () => {
  it("throws without material", () => {
    expect(() => offlineTopics([])).toThrow(/Add some material/);
  });

  it("groups chunks by section and covers every chunk", () => {
    const chunks = [chunk("a", REACT, "React"), chunk("b", JS, "JavaScript")];
    const topics = offlineTopics(chunks);
    expect(topics.map((t) => t.name)).toEqual(["React", "JavaScript"]);
    expect(topics.flatMap((t) => t.chunkIds).sort()).toEqual(["a", "b"]);
    for (const t of topics) {
      expect(t.priority).toBeGreaterThanOrEqual(1);
      expect(t.priority).toBeLessThanOrEqual(5);
    }
  });

  it("caps the number of topics at 10", () => {
    const chunks = Array.from({ length: 25 }, (_, i) => chunk(`c${i}`, `${REACT}\n${i}`, `Section ${i}`));
    expect(offlineTopics(chunks).length).toBeLessThanOrEqual(10);
  });
});

describe("offlineBreakdown", () => {
  it("extracts key points, pitfalls and examples from the material only", () => {
    const b = offlineBreakdown({ name: "React", summary: "", priority: 1, chunkIds: [], isGeneral: false }, reactTopic.chunks);
    expect(b.keyPoints.length).toBeGreaterThan(2);
    expect(b.keyPoints[0].importance).toBe(5);
    expect(b.pitfalls.join(" ")).toMatch(/Avoid calling hooks/);
    expect(b.examples.join(" ")).toMatch(/debounce/);
    // extractive: every key point's source is a real chunk
    for (const k of b.keyPoints) expect(k.sourceIds).toEqual(["t-react-c1"]);
  });
});

describe("offlineBreakdown key points", () => {
  it("never repeats a point (bold definitions vs plain sentences)", () => {
    const text = [
      "**Chloroplasts** — The organelles in plant cells where photosynthesis takes place.",
      "- **Ribosomes** — The structures that assemble proteins by translating messenger RNA.",
      "Eukaryotic cells, found in plants, animals and fungi, have a nucleus and membrane-bound organelles.",
    ].join("\n");
    const b = offlineBreakdown({ name: "Cells", summary: "", priority: 1, chunkIds: [], isGeneral: false }, [chunk("c", text)]);
    const contents = b.keyPoints.map((k) => k.content.toLowerCase().replace(/[^a-z]+/g, " ").trim());
    expect(new Set(contents).size).toBe(contents.length);
    expect(b.keyPoints).toHaveLength(3);
  });
});

describe("offlineFlashcards", () => {
  it("respects the requested count and has no duplicate fronts", () => {
    const cards = offlineFlashcards(reactTopic, 6);
    expect(cards).toHaveLength(6);
    expect(new Set(cards.map((c) => c.front.toLowerCase())).size).toBe(6);
  });

  it("keeps the original casing in cloze answers", () => {
    const cards = offlineFlashcards(reactTopic, 30).filter((c) => c.type === "cloze");
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      const answer = c.back.split("\n")[0];
      const sentence = c.back.split("\n\n")[1];
      expect(sentence).toContain(answer);
      expect(c.front).toContain("____");
    }
  });
});

describe("offlineQuiz", () => {
  const topics = [reactTopic, jsTopic];

  it("builds the requested number of questions of the requested types", () => {
    const qs = offlineQuiz(topics, { count: 6, types: ["mcq", "true_false", "short_answer"], difficulty: "mixed" });
    expect(qs).toHaveLength(6);
    expect(new Set(qs.map((q) => q.type))).toEqual(new Set(["mcq", "true_false", "short_answer"]));
    expect(new Set(qs.map((q) => q.prompt)).size).toBe(qs.length);
  });

  it("always includes the correct answer among MCQ options", () => {
    const qs = offlineQuiz(topics, { count: 10, types: ["mcq"], difficulty: "mixed" });
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) {
      expect(q.options).toHaveLength(4);
      expect(q.options).toContain(q.correctAnswer);
    }
  });

  it("fill-in-the-blank answers keep their casing and appear in the source sentence", () => {
    const qs = offlineQuiz(topics, { count: 8, types: ["fill_blank"], difficulty: "mixed" });
    expect(qs.length).toBeGreaterThan(0);
    for (const q of qs) {
      expect(q.prompt).toContain("____");
      expect(q.explanation).toContain(q.correctAnswer);
      expect(q.prompt.replace("____", q.correctAnswer)).toBe(q.explanation);
    }
  });
});

describe("offlineGrade", () => {
  const base = { correctAnswer: "", modelAnswer: "", rubric: [] as { criterion: string; points: number }[] };

  it("grades choice questions exactly, ignoring case and punctuation", () => {
    expect(offlineGrade({ ...base, type: "mcq", correctAnswer: "Closure", answer: "closure." }).score).toBe(1);
    expect(offlineGrade({ ...base, type: "true_false", correctAnswer: "True", answer: "False" }).score).toBe(0);
  });

  it("accepts small typos and plurals in fill-in-the-blank", () => {
    const g = (answer: string) => offlineGrade({ ...base, type: "fill_blank", correctAnswer: "useEffect", answer }).score;
    expect(g("useeffect")).toBe(1);
    expect(g("useEfect")).toBe(1);
    expect(g("useState")).toBe(0);
    expect(offlineGrade({ ...base, type: "fill_blank", correctAnswer: "promise", answer: "promises" }).score).toBe(1);
  });

  it("scores short answers by rubric coverage", () => {
    const q = {
      ...base,
      type: "short_answer" as const,
      correctAnswer: "A closure remembers variables from the scope where it was created.",
      rubric: [
        { criterion: "Mentions variables", points: 1 },
        { criterion: "Mentions scope", points: 1 },
      ],
    };
    const good = offlineGrade({ ...q, answer: "It is a function that keeps access to variables from its outer scope." });
    const weak = offlineGrade({ ...q, answer: "It is a kind of function in JavaScript code." });
    const empty = offlineGrade({ ...q, answer: "dunno" });
    expect(good.feedback.verdict).toBe("correct");
    expect(good.score).toBeGreaterThan(weak.score);
    expect(empty.score).toBe(0);
  });
});

describe("offlineMockGrade", () => {
  it("rewards a structured STAR answer over a vague one", () => {
    const args = { subtype: "behavioral", topic: null, question: "Tell me about a mistake.", alreadyFollowedUp: false, isGeneral: true };
    const vague = offlineMockGrade({ ...args, answer: "I made a mistake once and fixed it." });
    const star = offlineMockGrade({
      ...args,
      answer:
        "The situation was a release week where our checkout service was failing. My task was to find the cause before launch. First I added logging, then I traced the error to a cache bug, and I wrote a fix with tests. As a result, errors dropped by 90% and we launched on time. I learned to add alerts earlier.",
    });
    expect(star.feedback.overall).toBeGreaterThan(vague.feedback.overall);
    expect(vague.followUp.needed).toBe(true);
    expect(star.feedback.topicName).toBe("Behavioral");
  });

  it("never asks a second follow-up", () => {
    const r = offlineMockGrade({
      subtype: "technical",
      topic: jsTopic,
      question: "What is a Closure?",
      answer: "Not sure.",
      alreadyFollowedUp: true,
      isGeneral: false,
    });
    expect(r.followUp.needed).toBe(false);
    expect(r.feedback.scores).toHaveLength(5);
    for (const s of r.feedback.scores) {
      expect(s.score).toBeGreaterThanOrEqual(1);
      expect(s.score).toBeLessThanOrEqual(5);
    }
  });
});

describe("offlineReport", () => {
  const fb = (topicName: string, overall: number): MockFeedback =>
    ({
      topicId: null,
      topicName,
      question: "q",
      scores: [
        { dimension: "accuracy", score: overall, reason: "" },
        { dimension: "depth", score: overall, reason: "" },
      ],
      overall,
      didWell: ["Clear"],
      missing: [],
      modelAnswer: "",
      talkingPoints: [],
      isGeneral: false,
    }) as MockFeedback;

  it("averages scores and lists weak topics weakest first", () => {
    const r = offlineReport([fb("Hooks", 2), fb("CSS", 3), fb("Event loop", 4.5)]);
    expect(r.overallScore).toBe(3.2);
    expect(r.weakTopics.map((t) => t.name)).toEqual(["Hooks", "CSS"]);
    expect(r.dimensionAverages).toEqual([
      { dimension: "accuracy", score: 3.2 },
      { dimension: "depth", score: 3.2 },
    ]);
    expect(r.nextSteps.length).toBeLessThanOrEqual(5);
  });
});
