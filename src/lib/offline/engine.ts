/**
 * Offline engine: a heuristic implementation of the Generator interface that needs no API key.
 * It is extractive (it only reuses sentences from the material), so it never invents facts —
 * but it is far less insightful than Claude. Set ANTHROPIC_API_KEY to use Claude.
 */
import type { MockFeedback, MockReport, QuestionType } from "@/lib/db/schema";
import type {
  BreakdownDraft,
  CardDraft,
  ChunkInput,
  Generator,
  InterviewerInput,
  QuestionDraft,
  TopicDraft,
  TopicMaterial,
} from "@/lib/ai/types";
import { dimensionAverages } from "@/lib/ai/util";
import {
  codeBlocks,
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
  titleCase,
  topKeywords,
  type Definition,
} from "./text";

const joinText = (chunks: ChunkInput[]) => chunks.map((c) => c.content).join("\n\n");

function sourceFor(chunks: ChunkInput[], sentence: string): string[] {
  const probe = sentence.slice(0, 40).replace(/[*_`]/g, "");
  const hit = chunks.find((c) => c.content.replace(/[*_`]/g, "").replace(/\s+/g, " ").includes(probe));
  return hit ? [hit.id] : chunks[0] ? [chunks[0].id] : [];
}

const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

// ---------- topics ----------

export function offlineTopics(chunks: ChunkInput[]): TopicDraft[] {
  if (!chunks.length) throw new Error("Add some material (or set ANTHROPIC_API_KEY) so topics can be generated.");
  type G = { name: string | null; chunks: ChunkInput[] };
  const groups: G[] = [];
  chunks.forEach((c, i) => {
    const last = groups[groups.length - 1];
    const key = c.section ?? null;
    if (last && (key ? last.name === key : !last.name && last.chunks.length < 3 && i > 0)) last.chunks.push(c);
    else groups.push({ name: key, chunks: [c] });
  });
  // merge tiny groups into their neighbour
  for (let i = groups.length - 1; i > 0; i--) {
    if (joinText(groups[i].chunks).length < 350) {
      groups[i - 1].chunks.push(...groups[i].chunks);
      groups.splice(i, 1);
    }
  }
  while (groups.length > 10) {
    let best = 0;
    let bestSize = Infinity;
    for (let i = 0; i < groups.length - 1; i++) {
      const size = joinText(groups[i].chunks).length + joinText(groups[i + 1].chunks).length;
      if (size < bestSize) [best, bestSize] = [i, size];
    }
    groups[best].chunks.push(...groups[best + 1].chunks);
    groups.splice(best + 1, 1);
  }
  const corpus = groups.map((g) => joinText(g.chunks));
  const drafts = groups.map((g, i) => {
    const text = corpus[i];
    const kw = topKeywords(text, 10, corpus);
    const name = g.name ?? titleCase(kw.slice(0, 2).join(" & ") || `Part ${i + 1}`);
    const best = rankSentences(text, kw)[0]?.sentence ?? sentencesOf(text)[0] ?? "";
    return {
      name: truncate(name, 60),
      summary: truncate(best, 180),
      priority: 3,
      chunkIds: g.chunks.map((c) => c.id),
      isGeneral: false,
      weight: text.length * (1 + extractDefinitions(text).length * 0.15),
    };
  });
  const sorted = drafts.map((d) => d.weight).sort((a, b) => b - a);
  return drafts.map(({ weight, ...d }) => {
    const rank = sorted.indexOf(weight) / Math.max(1, sorted.length - 1);
    return { ...d, priority: Math.min(5, 1 + Math.floor(rank * 4)) };
  });
}

// ---------- breakdown ----------

const PITFALL = /\b(avoid|never|don't|do not|mistake|pitfall|common error|careful|instead of|beware|wrong|misconception|not the same|confus)/i;
const EXAMPLE = /\b(for example|e\.g\.|for instance|such as|example)\b/i;
const OPENS_WITH_EXAMPLE = /^(for example|for instance|e\.g\.)/i;

export function offlineBreakdown(topic: TopicDraft, chunks: ChunkInput[]): BreakdownDraft {
  const text = joinText(chunks);
  const kw = topKeywords(text, 12);
  const ranked = rankSentences(text, kw);
  const inOrder = sentencesOf(text);
  const defs = extractDefinitions(text);

  const summary = truncate(inOrder.slice(0, 2).join(" "), 320) || topic.summary;
  const explanation = ranked
    .slice(0, 5)
    .sort((a, b) => a.index - b.index)
    .map((r) => r.sentence)
    .join(" ");

  const keyPoints: BreakdownDraft["keyPoints"] = [];
  // Compare on plain text: definitions keep their **markup**, ranked sentences don't.
  const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const used = new Set<string>();
  const markUsed = (...texts: string[]) => texts.forEach((t) => used.add(plain(t)));
  for (const d of defs.slice(0, 4)) {
    keyPoints.push({ content: `${d.term} — ${d.definition}`, importance: 0, sourceIds: sourceFor(chunks, d.sentence) });
    markUsed(d.sentence, `${d.term} ${d.definition}`);
  }
  for (const r of ranked) {
    if (keyPoints.length >= 7) break;
    // pitfalls and "For example, …" sentences have their own sections
    if (used.has(plain(r.sentence)) || PITFALL.test(r.sentence) || OPENS_WITH_EXAMPLE.test(r.sentence)) continue;
    keyPoints.push({ content: r.sentence, importance: 0, sourceIds: sourceFor(chunks, r.sentence) });
    markUsed(r.sentence);
  }
  keyPoints.forEach((k, i) => (k.importance = Math.max(1, 5 - Math.floor((i * 5) / Math.max(keyPoints.length, 1)))));

  const pitfalls = inOrder.filter((s) => PITFALL.test(s)).slice(0, 3);
  const examples = [
    ...codeBlocks(text)
      .slice(0, 2)
      .map((c) => "```\n" + c + "\n```"),
    ...inOrder.filter((s) => EXAMPLE.test(s) && !used.has(plain(s))).slice(0, 2),
  ].slice(0, 3);

  return { summary, explanation: explanation || summary, keyPoints, pitfalls, examples };
}

// ---------- flashcards ----------

export function offlineFlashcards(topic: TopicMaterial, count: number): CardDraft[] {
  const text = joinText(topic.chunks);
  const kw = topKeywords(text, 15);
  const cards: CardDraft[] = [];
  const fronts = new Set<string>();
  const push = (c: CardDraft) => {
    const key = c.front.toLowerCase();
    if (fronts.has(key) || cards.length >= count) return;
    fronts.add(key);
    cards.push(c);
  };

  const defs = extractDefinitions(text);
  defs.forEach((d, i) =>
    push(
      i % 2 === 0
        ? { type: "term", front: d.term, back: d.definition, difficulty: "easy", sourceIds: sourceFor(topic.chunks, d.sentence) }
        : { type: "qa", front: `What is ${d.term}?`, back: d.definition, difficulty: "medium", sourceIds: sourceFor(topic.chunks, d.sentence) },
    ),
  );

  for (const chunk of topic.chunks) {
    for (const m of chunk.content.matchAll(/([^\n]*)\n```[\w-]*\n([\s\S]*?)```\s*\n?([^\n]*)/g)) {
      const code = m[2].trim();
      const explain = [m[1], m[3]].map((s) => s.replace(/[*_`#]/g, "").trim()).find((s) => s.length > 20);
      if (code.length > 10 && code.length < 700 && explain)
        push({ type: "code", front: "```\n" + code + "\n```\nWhat does this code do?", back: explain, difficulty: "hard", sourceIds: [chunk.id] });
    }
  }

  const ranked = rankSentences(text, kw);
  for (const { sentence } of ranked) {
    if (cards.length >= count) break;
    const target = kw.find((k) => new RegExp(`\\b${escapeRe(k)}\\b`, "i").test(sentence) && k.length > 3);
    if (!target) continue;
    const { prompt: front, answer } = blankOut(sentence, target);
    push({
      type: "cloze",
      front,
      back: `${answer}\n\n${sentence}`,
      difficulty: sentence.length > 140 ? "hard" : "medium",
      sourceIds: sourceFor(topic.chunks, sentence),
    });
  }
  return cards;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Blank the first occurrence of a (lowercased) keyword; the answer keeps the sentence's own casing. */
function blankOut(sentence: string, keyword: string) {
  const re = new RegExp(`\\b${escapeRe(keyword)}\\b`, "i");
  const answer = sentence.match(re)?.[0] ?? keyword;
  return { prompt: sentence.replace(re, "____"), answer };
}

// ---------- quiz ----------

export function offlineQuiz(topics: TopicMaterial[], config: { count: number; types: QuestionType[]; difficulty: string }, seed = "quiz"): QuestionDraft[] {
  const rand = seeded(seed + Date.now());
  const allDefs: (Definition & { topic: TopicMaterial })[] = topics.flatMap((t) => extractDefinitions(joinText(t.chunks)).map((d) => ({ ...d, topic: t })));
  const pools = new Map<QuestionType, QuestionDraft[]>(config.types.map((t) => [t, []]));
  const base = (t: TopicMaterial, sentence: string) => ({ topicId: t.id, sourceIds: sourceFor(t.chunks, sentence), rubric: [] as QuestionDraft["rubric"], marks: 1 });

  for (const d of shuffle(allDefs, rand)) {
    const others = allDefs.filter((o) => o.term.toLowerCase() !== d.term.toLowerCase());
    if (pools.has("mcq") && others.length >= 3) {
      const distractors = shuffle(others, rand).slice(0, 3);
      if (rand() < 0.5) {
        const options = shuffle([d.term, ...distractors.map((o) => o.term)], rand);
        pools.get("mcq")!.push({
          ...base(d.topic, d.sentence),
          type: "mcq",
          prompt: `Which term matches this description?\n\n“${d.definition}”`,
          options,
          correctAnswer: d.term,
          explanation: `${d.term}: ${d.definition}`,
          modelAnswer: `${d.term}: ${d.definition}`,
        });
      } else {
        const options = shuffle([d.definition, ...distractors.map((o) => o.definition)], rand).map((o) => truncate(o, 220));
        pools.get("mcq")!.push({
          ...base(d.topic, d.sentence),
          type: "mcq",
          prompt: `What best describes ${d.term}?`,
          options,
          correctAnswer: truncate(d.definition, 220),
          explanation: `${d.term}: ${d.definition}`,
          modelAnswer: `${d.term}: ${d.definition}`,
        });
      }
    }
    if (pools.has("true_false")) {
      const swap = others.length && rand() < 0.5 ? others[Math.floor(rand() * others.length)] : null;
      pools.get("true_false")!.push({
        ...base(d.topic, d.sentence),
        type: "true_false",
        prompt: `True or false: ${d.term} — ${swap ? swap.definition : d.definition}`,
        options: ["True", "False"],
        correctAnswer: swap ? "False" : "True",
        explanation: swap ? `False. That describes ${swap.term}. ${d.term}: ${d.definition}` : `True. ${d.term}: ${d.definition}`,
        modelAnswer: `${d.term}: ${d.definition}`,
      });
    }
    if (pools.has("short_answer")) {
      const kws = topKeywords(d.definition, 4).filter((k) => !d.term.toLowerCase().includes(k));
      const rubric = kws.length
        ? kws.slice(0, 3).map((k) => ({ criterion: `Mentions ${k}`, points: 1 }))
        : [{ criterion: "Gives an accurate definition", points: 2 }];
      pools.get("short_answer")!.push({
        ...base(d.topic, d.sentence),
        type: "short_answer",
        prompt: `In your own words, explain ${d.term}.`,
        options: null,
        correctAnswer: d.definition,
        explanation: `${d.term}: ${d.definition}`,
        modelAnswer: `${d.term} — ${d.definition}`,
        rubric,
        marks: rubric.reduce((n, r) => n + r.points, 0),
      });
    }
  }

  if (pools.has("fill_blank")) {
    for (const t of topics) {
      const text = joinText(t.chunks);
      const kw = topKeywords(text, 12);
      for (const { sentence } of rankSentences(text, kw).slice(0, 8)) {
        const target = kw.find((k) => k.length > 3 && new RegExp(`\\b${escapeRe(k)}\\b`, "i").test(sentence));
        if (!target) continue;
        const { prompt, answer } = blankOut(sentence, target);
        pools.get("fill_blank")!.push({
          ...base(t, sentence),
          type: "fill_blank",
          prompt,
          options: null,
          correctAnswer: answer,
          explanation: sentence,
          modelAnswer: sentence,
        });
      }
    }
  }

  // Round-robin across types (and therefore across topics, since pools are shuffled).
  const out: QuestionDraft[] = [];
  const lists = config.types.map((t) => shuffle(pools.get(t) ?? [], rand));
  const seen = new Set<string>();
  while (out.length < config.count && lists.some((l) => l.length)) {
    for (const l of lists) {
      const q = l.shift();
      if (q && !seen.has(q.prompt) && out.length < config.count) {
        seen.add(q.prompt);
        out.push(q);
      }
    }
  }
  return out;
}

// ---------- grading ----------

export function offlineGrade(input: { type: QuestionType; correctAnswer: string; modelAnswer: string; rubric: { criterion: string; points: number }[]; answer: string }) {
  const ans = normalizeAnswer(input.answer);
  const correct = normalizeAnswer(input.correctAnswer);
  if (input.type === "mcq" || input.type === "true_false") {
    const ok = ans === correct;
    return {
      score: ok ? 1 : 0,
      feedback: { verdict: ok ? "correct" : "incorrect", explanation: ok ? "Correct!" : `The correct answer is: ${input.correctAnswer}` } as const,
    };
  }
  if (input.type === "fill_blank") {
    const ok = ans === correct || (correct.length > 3 && levenshtein(ans, correct) <= Math.max(1, Math.floor(correct.length / 5))) || stem(ans) === stem(correct);
    return {
      score: ok ? 1 : 0,
      feedback: { verdict: ok ? "correct" : "incorrect", explanation: ok ? "Correct!" : `The missing word is “${input.correctAnswer}”.` } as const,
    };
  }
  // short answer: rubric keyword coverage
  const reference = `${input.correctAnswer} ${input.modelAnswer}`;
  const kws = topKeywords(reference, 6);
  const cov = coverage(input.answer, kws);
  const criteria = input.rubric.length
    ? input.rubric.map((r) => {
        const target = r.criterion.replace(/^Mentions\s+/i, "");
        const c = coverage(input.answer, contentWords(target).length ? [target] : kws);
        const awarded = r.criterion.startsWith("Mentions") ? (c.ratio >= 1 ? r.points : 0) : Math.round(cov.ratio * r.points * 2) / 2;
        return { criterion: r.criterion, awarded, max: r.points, reason: awarded >= r.points ? "Covered." : "Not clearly covered." };
      })
    : [{ criterion: "Key ideas", awarded: Math.round(cov.ratio * 2) / 2, max: 1, reason: "" }];
  const max = criteria.reduce((n, c) => n + c.max, 0);
  const got = criteria.reduce((n, c) => n + c.awarded, 0);
  const lengthOk = contentWords(input.answer).length >= 3;
  const score = lengthOk ? Math.min(1, Math.max(got / max, cov.ratio)) : 0;
  const verdict = score >= 0.75 ? "correct" : score >= 0.35 ? "partial" : "incorrect";
  return {
    score,
    feedback: {
      verdict,
      explanation:
        verdict === "correct"
          ? "Good answer — it covers the key ideas."
          : verdict === "partial"
            ? "Partly there. Compare with the model answer to see what to add."
            : "This misses the main idea. Review the model answer.",
      missing: cov.missing.slice(0, 4),
      criteria,
    } as const,
  };
}

// ---------- mock interview ----------

const BEHAVIORAL_QUESTIONS = [
  "Tell me about a time you had to learn something new quickly to deliver a project. What did you do?",
  "Describe a situation where you disagreed with a teammate. How did you handle it?",
  "Tell me about a mistake you made at work or in a project. What happened and what did you learn?",
  "Give me an example of a time you had to deliver under a tight deadline.",
  "Tell me about a project you're proud of. What was your specific contribution?",
  "Describe a time you received difficult feedback. How did you respond?",
  "Tell me about a time you improved a process or a piece of code that others relied on.",
  "Describe a situation where requirements were unclear. What did you do?",
  "Tell me about a time you helped a colleague or mentored someone.",
  "Give an example of a time you had to prioritise between competing tasks.",
];

function topicDefs(topic: TopicMaterial | null) {
  return topic ? extractDefinitions(joinText(topic.chunks)) : [];
}

function pickTerm(topic: TopicMaterial | null, transcript: string, rand: () => number) {
  const defs = topicDefs(topic).filter((d) => !transcript.toLowerCase().includes(d.term.toLowerCase()));
  return defs.length ? defs[Math.floor(rand() * defs.length)] : null;
}

export function offlineQuestion(input: InterviewerInput, index: number, topic: TopicMaterial | null): string {
  const role = input.space.context.role || input.space.context.subject || "this";
  const transcript = input.transcript.map((t) => t.content).join("\n");
  const rand = seeded(`${transcript.length}-${index}`);
  let subtype = input.config.subtype;
  if (subtype === "mixed") subtype = index % 3 === 0 ? "behavioral" : "technical";
  if (subtype === "behavioral" || !topic) {
    const unused = BEHAVIORAL_QUESTIONS.filter((q) => !transcript.includes(q));
    return unused[Math.floor(rand() * unused.length)] ?? BEHAVIORAL_QUESTIONS[index % BEHAVIORAL_QUESTIONS.length];
  }
  const d = pickTerm(topic, transcript, rand);
  const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
  if (subtype === "system_design") {
    return pick([
      `Imagine you're building a ${role} feature that leans heavily on ${topic.name}. How would you design it, and what trade-offs would you weigh?`,
      `How would you structure a medium-sized application around ${topic.name}? Walk me through the main components.`,
      `A product team asks you to scale something built on ${topic.name}. Where would you expect problems first, and how would you address them?`,
    ]);
  }
  if (subtype === "oral_exam") {
    return d
      ? pick([`Define ${d.term}.`, `Explain the role of ${d.term}.`, `What is ${d.term}, and why does it matter in ${topic.name}?`])
      : pick([`Explain ${topic.name} in your own words.`, `Describe the key ideas of ${topic.name}.`]);
  }
  return d
    ? pick([
        `Can you explain what ${d.term} is, and when you would use it?`,
        `How would you describe ${d.term} to a junior teammate?`,
        `What problem does ${d.term} solve, and what should people watch out for?`,
      ])
    : pick([`Walk me through ${topic.name}. What are the key ideas?`, `What are the most common mistakes people make with ${topic.name}?`]);
}

export function offlineInterviewerText(input: InterviewerInput): string {
  const d = input.directive;
  const exam = input.config.subtype === "oral_exam";
  const who = input.space.context.role ? ` for the ${input.space.context.role} role` : "";
  switch (d.kind) {
    case "open":
      return exam
        ? `Welcome. I'm your examiner today${input.space.context.subject ? ` for ${input.space.context.subject}` : ""}. We'll go through ${input.config.questionCount} questions — take your time with each.\n\n${offlineQuestion(input, d.questionIndex, d.topic)}`
        : `Hi, thanks for joining! I'm Sam, and I'll be interviewing you today${who}. We'll go through ${input.config.questionCount} questions.\n\n${offlineQuestion(input, d.questionIndex, d.topic)}`;
    case "next": {
      const acks = ["Thanks for that.", "Got it, thank you.", "Okay, thanks.", "Alright, let's keep going.", "Thank you."];
      return `${acks[d.questionIndex % acks.length]}\n\n${offlineQuestion(input, d.questionIndex, d.topic)}`;
    }
    case "follow_up":
      return `Let me push on that a little. Could you go deeper on ${d.focus}? A concrete example would help.`;
    case "close":
      return exam
        ? "That's the end of the exam. Well done for working through it — your marked report is ready."
        : "That's all the questions I have. Thanks for your time today — your feedback report is ready.";
  }
}

const STAR = {
  situation: /\b(when i was|at my (last|previous)|situation|context|we were|our team|the project)\b/i,
  task: /\b(my (role|task|job|responsibility)|i needed to|i had to|goal was|was responsible)\b/i,
  action: /\b(i (decided|built|wrote|led|created|implemented|talked|organi[sz]ed|proposed|refactored|set up|reached out|used))\b/i,
  result: /\b(result|as a result|outcome|reduced|increased|improved|saved|led to|\d+ ?%|shipped|launched|learned)\b/i,
};

export function offlineMockGrade(args: {
  subtype: string;
  topic: TopicMaterial | null;
  question: string;
  answer: string;
  alreadyFollowedUp: boolean;
  isGeneral: boolean;
}): { feedback: MockFeedback; followUp: { needed: boolean; focus: string } } {
  const { topic, question, answer } = args;
  const behavioral = args.subtype === "behavioral" || !topic || BEHAVIORAL_QUESTIONS.some((q) => question.includes(q));
  const sentences = answer.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 2);
  const wordCount = answer.trim().split(/\s+/).filter(Boolean).length;
  const avgLen = wordCount / Math.max(1, sentences.length);
  const depth = wordCount < 12 ? 1 : wordCount < 35 ? 2 : wordCount < 70 ? 3 : wordCount < 140 ? 4 : 5;
  const clarity = sentences.length === 0 ? 1 : avgLen > 40 ? 2 : avgLen < 4 ? 2 : avgLen <= 25 ? 4 + (wordCount > 40 ? 1 : 0) : 3;
  const connectors = (answer.match(/\b(first|then|because|for example|so that|finally|however|which means|in short)\b/gi) ?? []).length;

  let reference: string;
  let keywords: string[];
  let accuracy: number;
  let structure: number;
  const didWell: string[] = [];
  const missing: string[] = [];

  if (behavioral) {
    const hits = Object.entries(STAR).filter(([, re]) => re.test(answer)).map(([k]) => k);
    structure = Math.max(1, Math.min(5, 1 + hits.length + (wordCount > 80 ? 0 : -1)));
    accuracy = Math.max(1, Math.min(5, Math.round((hits.length / 4) * 4) + (/\d/.test(answer) ? 1 : 0)));
    for (const k of Object.keys(STAR)) (hits.includes(k) ? didWell : missing).push(hits.includes(k) ? `Covered the ${k}` : `Make the ${k} explicit`);
    if (!/\d/.test(answer)) missing.push("Quantify the result (time saved, % improvement, users affected)");
    reference =
      "Situation: I'd set the scene in one or two sentences — the team, the project and what was at stake. Task: then say exactly what I was responsible for. Action: the bulk of the answer — the specific steps I personally took and why, using “I” not “we”. Result: finish with a measurable outcome and what I learned or would do differently.";
    keywords = ["situation", "task", "action", "result"];
  } else {
    const defs = topicDefs(topic);
    const match = defs.find((d) => question.toLowerCase().includes(d.term.toLowerCase()));
    reference = match
      ? `${match.term}: ${match.definition} ${topic!.keyPoints.filter((k) => k.toLowerCase().includes(match.term.toLowerCase())).slice(0, 2).join(" ")}`
      : topic!.keyPoints.slice(0, 3).join(" ");
    if (!reference.trim()) reference = topic!.summary;
    keywords = topKeywords(reference, 7);
    const cov = coverage(answer, keywords);
    accuracy = Math.max(1, Math.min(5, Math.round(1 + cov.ratio * 5)));
    structure = Math.max(1, Math.min(5, (sentences.length >= 3 ? 3 : sentences.length >= 2 ? 2 : 1) + Math.min(2, connectors)));
    if (cov.covered.length) didWell.push(`Mentioned key ideas: ${cov.covered.slice(0, 4).join(", ")}`);
    if (/for example|e\.g\.|for instance|```/i.test(answer)) didWell.push("Used a concrete example");
    missing.push(...cov.missing.slice(0, 4).map((m) => `Didn't mention “${m}”`));
  }
  if (depth >= 4) didWell.push("Gave a reasonably detailed answer");
  if (depth <= 2) missing.push("Go deeper — explain the why, not just the what");
  if (clarity >= 4) didWell.push("Clear, well-sized sentences");

  const communication = Math.max(1, Math.min(5, Math.round((clarity + structure) / 2 + (connectors > 1 ? 0.5 : 0))));
  const scores = [
    { dimension: "accuracy", score: accuracy, reason: behavioral ? "How completely the STAR elements and outcome are covered." : "Coverage of the key ideas from your material." },
    { dimension: "depth", score: depth, reason: `${wordCount} words — ${depth >= 4 ? "good detail" : "could use more detail and reasoning"}.` },
    { dimension: "clarity", score: clarity, reason: clarity >= 4 ? "Easy to follow." : "Shorter, more direct sentences would help." },
    { dimension: "structure", score: structure, reason: behavioral ? "Judged against Situation → Task → Action → Result." : "Logical flow and signposting." },
    { dimension: "communication", score: communication, reason: "Overall delivery and confidence of the answer." },
  ];
  const overall = Math.round((scores.reduce((n, s) => n + s.score, 0) / scores.length) * 10) / 10;
  const talkingPoints = behavioral
    ? ["Open with one sentence of context", "Say “I”, not “we”, for your actions", "End with a number or a clear outcome", "Close with what you learned"]
    : (topic?.keyPoints ?? []).slice(0, 4).map((k) => truncate(k, 120));

  return {
    feedback: {
      topicId: behavioral ? null : topic?.id ?? null,
      topicName: behavioral ? "Behavioral" : topic?.name ?? "General",
      question,
      scores,
      overall,
      didWell: didWell.length ? didWell : ["You gave it a go — keep practising out loud"],
      missing,
      modelAnswer: reference,
      talkingPoints,
      isGeneral: behavioral || args.isGeneral,
    },
    followUp: {
      needed: !args.alreadyFollowedUp && overall < 3.2 && wordCount < 120,
      focus: behavioral ? "the specific actions you took and the measurable result" : missing[0]?.match(/“(.+)”/)?.[1] ?? topic?.name ?? "that",
    },
  };
}

export function offlineReport(feedback: MockFeedback[]): MockReport {
  const avg = feedback.length ? feedback.reduce((n, f) => n + f.overall, 0) / feedback.length : 0;
  const byTopic = new Map<string, number[]>();
  for (const f of feedback) byTopic.set(f.topicName, [...(byTopic.get(f.topicName) ?? []), f.overall]);
  const dims = dimensionAverages(feedback);
  const weakTopics = Array.from(byTopic, ([name, s]) => ({ name, mean: s.reduce((a, b) => a + b, 0) / s.length }))
    .filter((t) => t.mean < 3.3)
    .sort((a, b) => a.mean - b.mean)
    .map((t) => ({ name: t.name, reason: `Averaged ${t.mean.toFixed(1)}/5 on this topic.` }));
  const strongDims = dims.filter((d) => d.score >= 3.5).map((d) => `Strong ${d.dimension} (${d.score}/5)`);
  const weakDims = dims.filter((d) => d.score < 3).sort((a, b) => a.score - b.score);
  return {
    overallScore: Math.round(avg * 10) / 10,
    summary:
      avg >= 4
        ? "Excellent session — your answers were accurate and well structured. Keep this sharp with short daily reviews."
        : avg >= 3
          ? "Solid session with room to grow. Focus on the weak topics below and practise giving fuller, more structured answers."
          : "A useful baseline. Review the model answers, drill the weak topics with flashcards, then try another session.",
    strengths: strongDims.length ? strongDims : Array.from(new Set(feedback.flatMap((f) => f.didWell))).slice(0, 3),
    weakTopics,
    nextSteps: [
      ...weakTopics.slice(0, 2).map((t) => `Review the “${t.name}” breakdown and its flashcards`),
      ...weakDims.slice(0, 2).map((d) => `Work on ${d.dimension}: ${d.dimension === "depth" ? "explain the why and give an example" : d.dimension === "structure" ? "signpost your answer (first, then, finally)" : "practise answering out loud"}`),
      "Take a quiz on your weakest topic, then retry a mock session",
    ].slice(0, 5),
    dimensionAverages: dims,
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const offlineGenerator: Generator = {
  name: "offline",
  async topics(_ctx, _space, chunks) {
    return offlineTopics(chunks);
  },
  async breakdown(_ctx, _space, topic, chunks) {
    return offlineBreakdown(topic, chunks);
  },
  async overview(_ctx, space, topics, chunks) {
    const first = sentencesOf(joinText(chunks.slice(0, 2)))[0];
    const top = [...topics].slice(0, 2).map((t) => t.name);
    return `${first ? first + " " : ""}This Prep Space covers ${topics.length} topics: ${topics.map((t) => t.name).join(", ")}. Start with ${top.join(" and ")}, review your flashcards daily, and take a mock ${space.goalType === "exam" ? "exam" : "interview"} once you've been through the breakdowns.`;
  },
  async flashcards(_ctx, _space, topic, count) {
    return offlineFlashcards(topic, count);
  },
  async quiz(_ctx, _space, topics, config) {
    return offlineQuiz(topics, config);
  },
  async grade(_ctx, _space, input) {
    const r = offlineGrade(input);
    return { score: r.score, feedback: { ...r.feedback } };
  },
  async *interviewer(_ctx, input) {
    const text = offlineInterviewerText(input);
    for (const part of text.match(/\S+\s*/g) ?? []) {
      yield part;
      await sleep(18);
    }
  },
  async gradeMockAnswer(_ctx, input) {
    return offlineMockGrade({
      subtype: input.config.subtype,
      topic: input.topic,
      question: input.question,
      answer: input.exchange.filter((t) => t.role === "candidate").map((t) => t.content).join("\n"),
      alreadyFollowedUp: input.alreadyFollowedUp,
      isGeneral: !input.topic || input.topic.isGeneral,
    });
  },
  async report(_ctx, input) {
    return offlineReport(input.feedback);
  },
};
