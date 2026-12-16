/** Lightweight NLP helpers for the offline engine. Pure functions, unit-tested. */
import { splitSentences } from "@/lib/ingest/chunk";

export const STOPWORDS = new Set(
  `a about above after again against all also am an and any are as at be because been before being below between both but by can could did do does doing down during each either else even ever every few for from further get gets got had has have having he her here hers him his how however i if in into is it its itself just let like make makes many may me might more most much must my need never no nor not now of off often on once one only or other our ours out over own per rather really same see shall she should since so some such than that the their theirs them then there these they this those though through thus to too under until up upon us use used uses using very via was we well were what when where whether which while who whom whose why will with within without would yet you your yours also etc e.g i.e eg ie`.split(
    /\s+/,
  ),
);

const PRONOUN_SUBJECTS = new Set(["it", "this", "that", "these", "those", "they", "there", "he", "she", "we", "you", "which", "what", "one", "here"]);

export function words(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9+#.'-]*[a-z0-9+#]|[a-z]/g) ?? []).map((w) => w.replace(/'s$/, ""));
}

export function contentWords(text: string): string[] {
  return words(text).filter((w) => w.length > 2 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

/** Crude stemmer, good enough for overlap scoring (hooks ~ hook, rendering ~ render). */
export function stem(w: string): string {
  return w
    .replace(/(ies)$/, "y")
    .replace(/(sses)$/, "ss")
    .replace(/([^s])s$/, "$1")
    .replace(/(ing|ed)$/, "")
    .replace(/(ation)$/, "ate");
}

export function termFrequencies(text: string): Map<string, number> {
  const tf = new Map<string, number>();
  for (const w of contentWords(text)) tf.set(w, (tf.get(w) ?? 0) + 1);
  return tf;
}

/** Keywords that are frequent here but not everywhere (tf * idf across the given docs). */
export function topKeywords(text: string, n: number, corpus: string[] = []): string[] {
  const tf = termFrequencies(text);
  const docs = corpus.map((d) => new Set(contentWords(d)));
  const scored = Array.from(tf, ([w, f]) => {
    const df = docs.length ? docs.filter((d) => d.has(w)).length : 0;
    const idf = docs.length ? Math.log((1 + docs.length) / (1 + df)) + 1 : 1;
    return [w, f * idf * (w.length > 4 ? 1.2 : 1)] as const;
  });
  return scored
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([w]) => w);
}

export function sentencesOf(text: string): string[] {
  // drop code fences and markdown noise before splitting
  const prose = text
    .replace(/```[\s\S]*?```/g, " ")
    .split("\n")
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").replace(/[*_`#>]/g, "").trim())
    .filter(Boolean)
    .map((l) => (/[.!?:]$/.test(l) ? l : l + "."))
    .join("\n");
  return splitSentences(prose).filter((s) => {
    const n = s.split(/\s+/).length;
    return n >= 5 && n <= 60;
  });
}

export function codeBlocks(text: string): string[] {
  return Array.from(text.matchAll(/```[\w-]*\n([\s\S]*?)```/g), (m) => m[1].trim()).filter((c) => c.length > 10);
}

/** Rank sentences by keyword density (simple extractive summarisation). */
export function rankSentences(text: string, keywords: string[]): { sentence: string; score: number; index: number }[] {
  const kw = new Set(keywords.map(stem));
  return sentencesOf(text)
    .map((sentence, index) => {
      const cw = contentWords(sentence).map(stem);
      const hits = cw.filter((w) => kw.has(w)).length;
      const definitional = /\b(is|are|means|refers to|allows|lets|returns|used to)\b/i.test(sentence) ? 1.5 : 0;
      const score = (hits + definitional) / Math.sqrt(Math.max(cw.length, 4)) - index * 0.002;
      return { sentence, score, index };
    })
    .sort((a, b) => b.score - a.score);
}

export type Definition = { term: string; definition: string; sentence: string };

const DEF_VERBS = "is|are|refers to|means|describes|stores|returns|lets you|allows you to|allows|enables|represents|is called|is used to|are used to";

export function extractDefinitions(text: string): Definition[] {
  const out: Definition[] = [];
  const seen = new Set<string>();
  const add = (termRaw: string, defRaw: string, sentence: string) => {
    const term = termRaw.replace(/[*_`"“”]/g, "").replace(/^(an?|the)\s+/i, "").trim();
    const definition = defRaw.replace(/[*_]/g, "").trim().replace(/\s+/g, " ");
    const key = term.toLowerCase();
    if (!term || term.length > 50 || definition.length < 12 || seen.has(key)) return;
    if (PRONOUN_SUBJECTS.has(key.split(/\s+/)[0]) || STOPWORDS.has(key)) return;
    if (term.split(/\s+/).length > 5) return;
    seen.add(key);
    out.push({ term, definition: /[.!?]$/.test(definition) ? definition : definition + ".", sentence });
  };

  for (const rawLine of text.replace(/```[\s\S]*?```/g, "").split("\n")) {
    const line = rawLine.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim();
    // **Term** — definition / **Term**: definition / Term: definition
    const bold = line.match(/^\*\*(.+?)\*\*\s*(?:[:—–-]|\s-\s)\s*(.+)$/);
    if (bold) {
      add(bold[1], capitalise(bold[2]), line);
      continue;
    }
    const colon = line.match(/^([A-Z`][\w`().'\s/-]{1,45}?)\s*[:—–]\s+(.{12,})$/);
    if (colon && colon[1].split(/\s+/).length <= 5) {
      add(colon[1], capitalise(colon[2]), line);
      continue;
    }
  }
  for (const s of sentencesOf(text)) {
    const m = s.match(new RegExp(`^((?:an?\\s+|the\\s+)?[\\w\`().'/-]+(?:\\s+[\\w\`().'/-]+){0,4}?)\\s+(${DEF_VERBS})\\s+(.{12,})$`, "i"));
    if (m) add(m[1], /^(is|are|means|refers to)$/i.test(m[2]) ? capitalise(m[3]) : capitalise(`${m[2]} ${m[3]}`), s);
  }
  return out;
}

function capitalise(s: string) {
  const t = s.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

export function titleCase(s: string) {
  return s.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

/** Overlap between an answer and a reference, on stemmed content words. */
export function coverage(answer: string, keywords: string[]) {
  const have = new Set(contentWords(answer).map(stem));
  const covered: string[] = [];
  const missing: string[] = [];
  for (const k of keywords) {
    const parts = contentWords(k).map(stem);
    if (parts.length && parts.every((p) => have.has(p))) covered.push(k);
    else missing.push(k);
  }
  return { covered, missing, ratio: keywords.length ? covered.length / keywords.length : 0 };
}

export function normalizeAnswer(s: string) {
  return s
    .toLowerCase()
    .replace(/[`"'“”‘’.,;:!?()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

export function shuffle<T>(arr: T[], rand: () => number = Math.random): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Deterministic PRNG so offline generation is repeatable for the same input. */
export function seeded(seedText: string) {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) h = Math.imul(h ^ seedText.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
