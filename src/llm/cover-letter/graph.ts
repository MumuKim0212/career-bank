// Question -> recommend 2-3 candidates -> user selects (interrupt) -> generate -> verify -> save.
import { Annotation, Command, END, START, StateGraph, interrupt } from "@langchain/langgraph";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { coverLetters } from "@/db/schema";
import { loadCandidates, type Candidate } from "@/db/cover-letters";
import { getCheckpointer } from "@/llm/checkpointer";
import { MODEL_NAME, getModel } from "@/llm/model";
import { verifyText, type VerifiedSentence } from "@/llm/verify/verify";
import { GENERATE_VERSION, generatePrompt, recommendPrompt, recommendSchema } from "./prompt";

export type Pick = { id: string; reason: string };
export type Choice = { picks: Pick[]; options: { id: string; label: string }[] };

const State = Annotation.Root({
  userId: Annotation<string>,
  coverId: Annotation<string>,
  question: Annotation<string>,
  charLimit: Annotation<number>,
  posting: Annotation<string | null>,
  candidates: Annotation<Candidate[]>,
  picks: Annotation<Pick[]>,
  selected: Annotation<string[]>,
  content: Annotation<string>,
  verification: Annotation<VerifiedSentence[]>,
});

const builder = new StateGraph(State)
  .addNode("recommend", async (s) => {
    if (s.candidates.length === 0) return { picks: [] };
    const out = await getModel().withStructuredOutput(recommendSchema).invoke(recommendPrompt(s.question, s.posting, s.candidates));
    // The model sometimes drops the "E:"/"S:" prefix or keeps the brackets; uuids are unique either way.
    const resolve = (raw: string) => {
      const id = raw.replace(/[[\]\s]/g, "");
      return s.candidates.find((c) => c.id === id || c.id.endsWith(`:${id}`))?.id;
    };
    const picks = out.picks.flatMap((p) => {
      const id = resolve(p.id);
      return id ? [{ id, reason: p.reason }] : [];
    });
    return { picks: picks.slice(0, 3) };
  })
  .addNode("choose", (s) => {
    const choice: Choice = { picks: s.picks, options: s.candidates.map(({ id, label }) => ({ id, label })) };
    const ids = interrupt<Choice, string[]>(choice);
    const known = new Set(s.candidates.map((c) => c.id));
    return { selected: ids.filter((id) => known.has(id)) };
  })
  .addNode("generate", async (s) => {
    const selected = s.candidates.filter((c) => s.selected.includes(c.id));
    const res = await getModel().invoke(generatePrompt(s.question, s.charLimit, s.posting, selected));
    return { content: res.text.trim() };
  })
  .addNode("verify", async (s) => {
    const selected = s.candidates.filter((c) => s.selected.includes(c.id));
    return { verification: await verifyText(s.content, selected) };
  })
  .addNode("save", async (s) => {
    await db
      .update(coverLetters)
      .set({ content: s.content, model: MODEL_NAME, promptVersion: GENERATE_VERSION, verification: s.verification })
      .where(and(eq(coverLetters.id, s.coverId), eq(coverLetters.userId, s.userId)));
    return {};
  })
  .addEdge(START, "recommend")
  .addEdge("recommend", "choose")
  .addEdge("choose", "generate")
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

export async function getCoverChoice(userId: string, coverId: string): Promise<Choice | null> {
  const snap = await (await graph()).getState(config(userId, coverId));
  return (snap.tasks.flatMap((t) => t.interrupts).map((i) => i.value as Choice)[0]) ?? null;
}
