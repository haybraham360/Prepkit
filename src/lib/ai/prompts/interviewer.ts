import type Anthropic from "@anthropic-ai/sdk";
import type { InterviewerInput } from "../types";
import { describeSpace, labelChunks } from "./shared";

const PERSONA: Record<string, string> = {
  technical: "a senior engineer running a technical interview: concept questions, 'explain X', debugging scenarios and trade-offs",
  behavioral: "a hiring manager running a behavioral interview: STAR-format questions about past experience",
  system_design: "a staff engineer running a system design interview: open-ended design problems with probing follow-ups",
  mixed: "an interviewer running a mixed interview: alternate technical and behavioral questions",
  oral_exam: "an examiner running an oral exam: precise, exam-style questions in the learner's subject",
};

export function interviewerRequest(input: InterviewerInput) {
  const { space, config, directive } = input;
  const exam = config.subtype === "oral_exam";
  const topic = "topic" in directive ? directive.topic : null;
  const { text } = labelChunks(topic?.chunks ?? [], 2500, 25_000);

  // The stable part of the system prompt is cached across turns of the same session.
  const stable = `You are ${PERSONA[config.subtype]}.
${describeSpace(space)}

How you behave:
- Ask exactly ONE question per message. Never list several questions.
- Stay in character as the ${exam ? "examiner" : "interviewer"} for the whole session. Be warm but professional; keep messages short (1-4 sentences, plus a code snippet if needed).
- Base questions on the learner's material and the stated ${exam ? "subject" : "role and seniority"}.
- Do NOT reveal model answers, scores or corrections during the session — feedback is shown separately by the app.
- Messages inside <director> tags come from the app, not the candidate. Follow them silently and never mention them.`;

  let note: string;
  switch (directive.kind) {
    case "open":
      note = `Open the session: greet the candidate in one sentence, then ask question ${directive.questionIndex} of ${config.questionCount}${topic ? ` on the topic "${topic.name}"` : ""}.`;
      break;
    case "next":
      note = `Briefly acknowledge the last answer (a few words, no evaluation), then ask question ${directive.questionIndex} of ${config.questionCount}${topic ? ` on the topic "${topic.name}"` : ""}. Topics already covered: ${input.coveredTopics.join(", ") || "none"}.`;
      break;
    case "follow_up":
      note = `Ask ONE probing follow-up on the candidate's last answer. Focus: ${directive.focus}`;
      break;
    case "close":
      note = `That was the last question. Thank the candidate warmly in 1-2 sentences and tell them their report is ready. Do not ask anything else.`;
      break;
  }

  const material = text ? `\n<material topic="${topic?.name}">\n${text}\n</material>` : "";

  const messages: Anthropic.MessageParam[] = [];
  messages.push({ role: "user", content: "(The candidate has joined the session.)" });
  for (const t of input.transcript) {
    const role = t.role === "interviewer" ? "assistant" : "user";
    const last = messages[messages.length - 1];
    if (last && last.role === role && typeof last.content === "string") last.content += "\n\n" + t.content;
    else messages.push({ role, content: t.content });
  }
  const directiveText = `<director>${note}${material}</director>`;
  const last = messages[messages.length - 1];
  if (last.role === "user" && typeof last.content === "string") last.content += "\n\n" + directiveText;
  else messages.push({ role: "user", content: directiveText });

  const system: Anthropic.TextBlockParam[] = [{ type: "text", text: stable, cache_control: { type: "ephemeral" } }];
  return { system, messages };
}
