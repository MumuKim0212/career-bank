// Question -> analyze posting (optional) -> recommend 2-3 candidates -> user selects (interrupt)
// -> follow-up questions -> user answers or skips (interrupt) -> generate -> verify -> save.
import { Annotation, Command, END, START, StateGraph, interrupt } from "@langchain/langgraph";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { coverLetters } from "@/db/schema";
import { loadCandidates, type Candidate } from "@/db/cover-letters";
import { getCheckpointer } from "@/llm/checkpointer";
import { MODEL_NAME, getModel } from "@/llm/model";
import { verifyText, type VerifiedSentence } from "@/llm/verify/verify";
import {
  GENERATE_VERSION,
  analyzePrompt,
  analyzeSchema,
  followUpPrompt,
  followUpSchema,
  generatePrompt,
  recommendPrompt,
  recommendSchema,
} from "./prompt";

// requirements are optional: threads interrupted before M9 lack them.
export type Pick = { id: string; reason: string; requirements?: string[] };
export type Choice = { picks: Pick[]; options: { id: string; label: string }[]; requirements?: string[] };
export type FollowUp = { questions: string[] };
type Answered = { question: string; answer: string };

const State = Annotation.Root({
  userId: Annotation<string>,
  coverId: Annotation<string>,
  question: Annotation<string>,
  charLimit: Annotation<number>,
  posting: Annotation<string | null>,
  requirements: Annotation<string[]>,
  candidates: Annotation<Candidate[]>,
  picks: Annotation<Pick[]>,
  selected: Annotation<string[]>,
  questions: Annotation<string[]>,
  followUp: Annotation<Answered[]>,
  content: Annotation<string>,
  verification: Annotation<VerifiedSentence[]>,
});

// Selected experiences/stories plus the user's follow-up answers: the facts generation and verification may use.
function sources(s: typeof State.State): Candidate[] {
  const selected = s.candidates.filter((c) => s.selected.includes(c.id));
  const answered = (s.followUp ?? []).filter((f) => f.answer);
  if (answered.length === 0) return selected;
  const text = answered.map((f) => `질문: ${f.question}\n답: ${f.answer}`).join("\n");
  return [...selected, { id: "A:answers", label: "추가 답변", text }];
}

const builder = new StateGraph(State)
  .addNode("analyze", async (s) => {
    if (!s.posting || s.candidates.length === 0) return { requirements: [] };
    const out = await getModel().withStructuredOutput(analyzeSchema).invoke(analyzePrompt(s.posting));
    return { requirements: out.requirements.map((r) => r.trim()).filter(Boolean).slice(0, 8) };
  })
  .addNode("recommend", async (s) => {
    if (s.candidates.length === 0) return { picks: [] };
    const out = await getModel()
      .withStructuredOutput(recommendSchema)
      .invoke(recommendPrompt(s.question, s.requirements, s.candidates));
    // The model sometimes drops the "E:"/"S:" prefix or keeps the brackets; uuids are unique either way.
    const resolve = (raw: string) => {
      const id = raw.replace(/[[\]\s]/g, "");
      return s.candidates.find((c) => c.id === id || c.id.endsWith(`:${id}`))?.id;
    };
    const picks = out.picks.flatMap((p) => {
      const id = resolve(p.id);
      // Keep only requirements that exist in the analyzed list.
      return id ? [{ id, reason: p.reason, requirements: p.requirements.filter((r) => s.requirements.includes(r)) }] : [];
    });
    return { picks: picks.slice(0, 3) };
  })
  .addNode("choose", (s) => {
    const choice: Choice = {
      picks: s.picks,
      options: s.candidates.map(({ id, label }) => ({ id, label })),
      requirements: s.requirements,
    };
    const ids = interrupt<Choice, string[]>(choice);
    const known = new Set(s.candidates.map((c) => c.id));
    return { selected: ids.filter((id) => known.has(id)) };
  })
  // LLM call and interrupt are separate nodes: a resumed node reruns from the top.
  .addNode("ask", async (s) => {
    const out = await getModel().withStructuredOutput(followUpSchema).invoke(followUpPrompt(s.question, sources(s)));
    return { questions: out.questions.map((q) => q.trim()).filter(Boolean).slice(0, 3) };
  })
  .addNode("answer", (s) => {
    if (s.questions.length === 0) return { followUp: [] };
    const answers = interrupt<FollowUp, string[]>({ questions: s.questions });
    return { followUp: s.questions.map((question, i) => ({ question, answer: (answers[i] ?? "").trim() })) };
  })
  .addNode("generate", async (s) => {
    const res = await getModel().invoke(generatePrompt(s.question, s.charLimit, s.posting, sources(s)));
    return { content: res.text.trim() };
  })
  .addNode("verify", async (s) => ({ verification: await verifyText(s.content, sources(s)) }))
  .addNode("save", async (s) => {
    await db
      .update(coverLetters)
      .set({
        content: s.content,
        model: MODEL_NAME,
        promptVersion: GENERATE_VERSION,
        verification: s.verification,
        selection: { picked: s.picks.map((p) => p.id), selected: s.selected },
        followUp: s.followUp ?? [],
      })
      .where(and(eq(coverLetters.id, s.coverId), eq(coverLetters.userId, s.userId)));
    return {};
  })
  .addEdge(START, "analyze")
  .addEdge("analyze", "recommend")
  .addEdge("recommend", "choose")
  .addEdge("choose", "ask")
  .addEdge("ask", "answer")
  .addEdge("answer", "generate")
  .addEdge("generate", "verify")
  .addEdge("verify", "save")
  .addEdge("save", END);

const config = (userId: string, coverId: string) => ({ configurable: { thread_id: `${userId}:cover:${coverId}` } });
const graph = async () => builder.compile({ checkpointer: await getCheckpointer() });

export async function startCover(userId: string, coverId: string, input: { question: string; charLimit: number; posting: string | null }) {
  const candidates = await loadCandidates(userId);
  await (await graph()).invoke({ ...input, userId, coverId, candidates }, config(userId, coverId));
}

export async function retryCover(userId: string, coverId: string) {
  await (await graph()).invoke(null, config(userId, coverId));
}

export async function chooseCover(userId: string, coverId: string, ids: string[]) {
  await (await graph()).invoke(new Command({ resume: ids }), config(userId, coverId));
}

export async function answerCover(userId: string, coverId: string, answers: string[]) {
  await (await graph()).invoke(new Command({ resume: answers }), config(userId, coverId));
}

// The pending interrupt, if any: a Choice (pick experiences) or a FollowUp (answer questions).
export async function getCoverPending(userId: string, coverId: string): Promise<Choice | FollowUp | null> {
  const snap = await (await graph()).getState(config(userId, coverId));
  return (snap.tasks.flatMap((t) => t.interrupts).map((i) => i.value as Choice | FollowUp)[0]) ?? null;
}
