/** Pure text utilities for ingestion — no I/O, fully unit-tested. */

export type Page = { page: number | null; text: string };

export type ChunkDraft = {
  ordinal: number;
  content: string;
  page: number | null;
  section: string | null;
  tokenCount: number;
};

export const estimateTokens = (s: string) => Math.ceil(s.length / 4);

/** Normalise whitespace, strip control chars, fix hyphenated line breaks from PDFs. */
export function cleanText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/­/g, "") // soft hyphens
    .replace(/(\w)-\n(\w)/g, "$1$2") // de-hyphenate across line breaks
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const MD_HEADING = /^(#{1,4})\s+(.+?)\s*#*$/;

/** A line that looks like a heading: markdown heading, or a short Title-ish line without end punctuation. */
export function headingOf(line: string): string | null {
  const t = line.trim();
  const md = t.match(MD_HEADING);
  if (md) return md[2].replace(/[*_`]/g, "").trim();
  if (
    t.length >= 3 &&
    t.length <= 70 &&
    !/[.:;,?!)]$/.test(t) &&
    !/^[-*•\d]/.test(t) &&
    /^[A-Z]/.test(t) &&
    t.split(/\s+/).length <= 8 &&
    // most words capitalised, or ALL CAPS
    (t === t.toUpperCase() ||
      t.split(/\s+/).filter((w) => /^[A-Z0-9]/.test(w)).length >= Math.ceil(t.split(/\s+/).length * 0.6))
  ) {
    return t;
  }
  return null;
}

type Block = { text: string; page: number | null; section: string | null };

/** Split pages into paragraph blocks, remembering the most recent heading. Code fences stay whole. */
export function toBlocks(pages: Page[]): Block[] {
  const blocks: Block[] = [];
  let section: string | null = null;
  for (const { page, text } of pages) {
    const lines = cleanText(text).split("\n");
    let buf: string[] = [];
    let inFence = false;
    const flush = () => {
      const t = buf.join("\n").trim();
      if (t) blocks.push({ text: t, page, section });
      buf = [];
    };
    for (const line of lines) {
      if (line.trim().startsWith("```")) {
        if (!inFence) flush();
        inFence = !inFence;
        buf.push(line);
        if (!inFence) flush();
        continue;
      }
      if (inFence) {
        buf.push(line);
        continue;
      }
      const h = headingOf(line);
      if (h) {
        flush();
        section = h;
        continue;
      }
      if (line.trim() === "") flush();
      else buf.push(line);
    }
    if (inFence) buf.push("```");
    flush();
  }
  return blocks;
}

/**
 * Greedy chunker: packs blocks into ~targetTokens chunks without crossing section boundaries,
 * with a small overlap (the tail of the previous chunk) for context continuity.
 */
export function chunkPages(
  pages: Page[],
  opts: { targetTokens?: number; maxTokens?: number; overlapTokens?: number } = {},
): ChunkDraft[] {
  const target = opts.targetTokens ?? 600;
  const max = opts.maxTokens ?? 800;
  const overlap = opts.overlapTokens ?? 60;
  const blocks = splitOversized(toBlocks(pages), max);
  const out: ChunkDraft[] = [];
  let cur: Block[] = [];

  const emit = () => {
    if (!cur.length) return;
    const content = cur.map((b) => b.text).join("\n\n");
    out.push({
      ordinal: out.length,
      content,
      page: cur[0].page,
      section: cur[0].section,
      tokenCount: estimateTokens(content),
    });
  };

  for (const b of blocks) {
    const curTokens = estimateTokens(cur.map((x) => x.text).join("\n\n"));
    const sectionChanged = cur.length > 0 && b.section !== cur[cur.length - 1].section;
    if (cur.length && (sectionChanged || curTokens + estimateTokens(b.text) > target)) {
      emit();
      const prev = cur[cur.length - 1];
      cur = [];
      if (!sectionChanged && overlap > 0) {
        const tail = tailText(prev.text, overlap * 4);
        if (tail && tail !== prev.text) cur.push({ ...prev, text: tail });
      }
    }
    cur.push(b);
  }
  emit();
  return out;
}

function splitOversized(blocks: Block[], maxTokens: number): Block[] {
  const out: Block[] = [];
  for (const b of blocks) {
    if (estimateTokens(b.text) <= maxTokens) {
      out.push(b);
      continue;
    }
    const sentences = splitSentences(b.text);
    let buf = "";
    for (const s of sentences) {
      if (buf && estimateTokens(buf + " " + s) > maxTokens) {
        out.push({ ...b, text: buf });
        buf = "";
      }
      // a single enormous "sentence": hard-wrap
      if (estimateTokens(s) > maxTokens) {
        for (let i = 0; i < s.length; i += maxTokens * 4) out.push({ ...b, text: s.slice(i, i + maxTokens * 4) });
        continue;
      }
      buf = buf ? buf + " " + s : s;
    }
    if (buf) out.push({ ...b, text: buf });
  }
  return out;
}

function tailText(text: string, chars: number): string {
  if (text.length <= chars) return "";
  const slice = text.slice(-chars);
  const firstStop = slice.search(/[.!?]\s/);
  return firstStop >= 0 ? slice.slice(firstStop + 2).trim() : slice.trim();
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"'(`])/)
    .map((s) => s.trim())
    .filter(Boolean);
}
