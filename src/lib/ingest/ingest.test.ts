import { describe, expect, it } from "vitest";
import { chunkPages, cleanText, headingOf, splitSentences, toBlocks } from "./chunk";
import { detectKind, extractPages, sniffMatches } from "./parse";

const enc = (s: string) => new TextEncoder().encode(s);

describe("cleanText", () => {
  it("normalises newlines, control chars and PDF hyphenation", () => {
    expect(cleanText("Recon-\nciliation\r\n\r\n\r\n\r\nnext\u0007  line")).toBe("Reconciliation\n\nnext line");
  });
});

describe("headingOf", () => {
  it.each([
    ["## State Management", "State Management"],
    ["Event Loop Basics", "Event Loop Basics"],
    ["INTRODUCTION", "INTRODUCTION"],
  ])("detects %s", (line, out) => {
    expect(headingOf(line)).toBe(out);
  });

  it.each(["This is a normal sentence.", "- bullet item", "lowercase start here", "Ends with colon:"])(
    "rejects %s",
    (line) => {
      expect(headingOf(line)).toBeNull();
    },
  );
});

describe("toBlocks", () => {
  it("tracks the current section and keeps code fences whole", () => {
    const blocks = toBlocks([
      { page: 1, text: "# Hooks\nuseState holds state.\n\n```js\nconst [a, b] = useState(0);\n\nb(1);\n```\n# Effects\nuseEffect runs after render." },
    ]);
    expect(blocks.map((b) => b.section)).toEqual(["Hooks", "Hooks", "Effects"]);
    expect(blocks[1].text).toContain("b(1);");
    expect(blocks[1].text.startsWith("```")).toBe(true);
  });
});

describe("chunkPages", () => {
  it("never mixes sections in one chunk", () => {
    const chunks = chunkPages([{ page: null, text: "# A\nAlpha text here.\n\n# B\nBeta text here." }]);
    expect(chunks.map((c) => [c.section, c.content])).toEqual([
      ["A", "Alpha text here."],
      ["B", "Beta text here."],
    ]);
    expect(chunks.map((c) => c.ordinal)).toEqual([0, 1]);
  });

  it("splits long material and respects the max size", () => {
    const para = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} talks about caching layers.`).join(" ");
    const text = Array.from({ length: 6 }, () => para).join("\n\n");
    const chunks = chunkPages([{ page: 1, text }], { targetTokens: 200, maxTokens: 300, overlapTokens: 20 });
    expect(chunks.length).toBeGreaterThan(3);
    // overlap may add a little on top of a full block, but nothing runs away
    for (const c of chunks) expect(c.tokenCount).toBeLessThanOrEqual(300 + 20 + 5);
  });

  it("hard-wraps a single enormous run-on sentence", () => {
    const chunks = chunkPages([{ page: 1, text: "x".repeat(10_000) }], { targetTokens: 500, maxTokens: 500, overlapTokens: 0 });
    expect(chunks.every((c) => c.content.length <= 2000)).toBe(true);
    expect(chunks.map((c) => c.content).join("")).toHaveLength(10_000);
  });
});

describe("splitSentences", () => {
  it("splits on terminal punctuation before a capital", () => {
    expect(splitSentences("One here. Two there! three stays. Four?")).toEqual(["One here.", "Two there! three stays.", "Four?"]);
  });
});

describe("detectKind / sniffMatches", () => {
  it("detects by extension or mime", () => {
    expect(detectKind("notes.PDF")).toBe("pdf");
    expect(detectKind("x", "application/pdf")).toBe("pdf");
    expect(detectKind("cv.docx")).toBe("docx");
    expect(detectKind("readme.markdown")).toBe("md");
    expect(detectKind("a.txt")).toBe("txt");
    expect(detectKind("image.png", "image/png")).toBeNull();
  });

  it("rejects files whose bytes don't match the claimed type", () => {
    expect(sniffMatches("pdf", enc("%PDF-1.7"))).toBe(true);
    expect(sniffMatches("pdf", enc("hello"))).toBe(false);
    expect(sniffMatches("docx", new Uint8Array([0x50, 0x4b, 3, 4]))).toBe(true);
    expect(sniffMatches("docx", enc("not a zip"))).toBe(false);
    expect(sniffMatches("txt", enc("plain text"))).toBe(true);
    expect(sniffMatches("txt", new Uint8Array([104, 0, 105]))).toBe(false);
  });
});

describe("extractPages", () => {
  it("reads plain text and markdown", async () => {
    const pages = await extractPages("md", enc("# Title\n\nSome notes about closures and how they capture variables."));
    expect(pages.map((p) => p.text).join("\n")).toContain("capture variables");
  });

  it("rejects files with almost no text", async () => {
    await expect(extractPages("txt", enc("tiny"))).rejects.toThrow(/no readable text/i);
  });
});
