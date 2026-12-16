import { describe, expect, it } from "vitest";
import {
  contentWords,
  coverage,
  extractDefinitions,
  levenshtein,
  normalizeAnswer,
  rankSentences,
  seeded,
  sentencesOf,
  shuffle,
  stem,
  topKeywords,
  words,
} from "./text";

describe("words / contentWords", () => {
  it("lowercases and keeps technical tokens", () => {
    expect(words("Use C++ and C# with Node.js")).toEqual(["use", "c++", "and", "c#", "with", "node.js"]);
  });

  it("drops stopwords, short words and numbers", () => {
    expect(contentWords("The cache is 42 times faster than an index")).toEqual(["cache", "times", "faster", "index"]);
  });
});

describe("stem", () => {
  it.each([
    ["hooks", "hook"],
    ["libraries", "library"],
    ["rendering", "render"],
    ["classes", "class"],
    ["validation", "validate"],
  ])("%s -> %s", (input, out) => {
    expect(stem(input)).toBe(out);
  });
});

describe("topKeywords", () => {
  it("ranks frequent content words first", () => {
    const kws = topKeywords("Closures capture variables. A closure keeps variables alive. Closures are functions.", 2);
    expect(kws).toContain("variables");
    expect(kws).toContain("closures");
  });

  it("down-weights words common across the corpus", () => {
    const text = "react react react hooks hooks";
    const corpus = ["react is here", "react again", "react everywhere"];
    expect(topKeywords(text, 1, corpus)).toEqual(["hooks"]);
  });
});

describe("sentencesOf", () => {
  it("strips markdown and code fences and drops fragments", () => {
    const text = "# Title\n- **Hooks** let function components use state.\n```js\nconst x = 1;\n```\nToo short.";
    expect(sentencesOf(text)).toEqual(["Hooks let function components use state."]);
  });
});

describe("rankSentences", () => {
  it("prefers keyword-dense, definitional sentences", () => {
    const text =
      "The weather was nice that day in the office. A closure is a function that captures variables from its scope. We had lunch together after the meeting.";
    const [top] = rankSentences(text, ["closure", "function", "variables"]);
    expect(top.sentence).toMatch(/^A closure is/);
  });
});

describe("extractDefinitions", () => {
  it("finds bold, colon and 'X is Y' definitions", () => {
    const text = [
      "**Memoization** — caching the result of a function call.",
      "Debounce: delaying a call until input has stopped for a while.",
      "A promise is an object representing a value that may arrive later.",
    ].join("\n");
    const terms = extractDefinitions(text).map((d) => d.term);
    expect(terms).toEqual(expect.arrayContaining(["Memoization", "Debounce", "promise"]));
  });

  it("ignores pronoun subjects", () => {
    expect(extractDefinitions("It is a very important thing to remember always.")).toEqual([]);
  });
});

describe("coverage", () => {
  it("matches stemmed keywords", () => {
    const r = coverage("Hooks manage rendering state", ["hook", "render", "cache"]);
    expect(r.covered).toEqual(["hook", "render"]);
    expect(r.missing).toEqual(["cache"]);
    expect(r.ratio).toBeCloseTo(2 / 3);
  });

  it("is zero for no keywords", () => {
    expect(coverage("anything", []).ratio).toBe(0);
  });
});

describe("normalizeAnswer / levenshtein", () => {
  it("normalizes case, punctuation and spacing", () => {
    expect(normalizeAnswer("  “useEffect”,  Hook! ")).toBe("useeffect hook");
  });

  it("computes edit distance", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(levenshtein("same", "same")).toBe(0);
    expect(levenshtein("", "abc")).toBe(3);
  });
});

describe("seeded / shuffle", () => {
  it("is deterministic for the same seed", () => {
    const a = seeded("x");
    const b = seeded("x");
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it("shuffles without losing or mutating elements", () => {
    const input = [1, 2, 3, 4, 5, 6];
    const out = shuffle(input, seeded("s"));
    expect(out.slice().sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
