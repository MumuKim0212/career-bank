// Source text -> experience drafts -> one round of questions -> saved drafts with provenance and numeric claims.
import { Annotation, Command, END, START, StateGraph, interrupt } from "@langchain/langgraph";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { experienceTags, experiences, fieldProvenance, numericClaims, sources } from "@/db/schema";
import { getCheckpointer } from "@/llm/checkpointer";
import { MODEL_NAME, getModel } from "@/llm/model";
import { normalizeTags } from "@/lib/tech-dictionary";
import { aiFields, applyAnswers, buildQuestions, claimsFor, cleanDraft, type Draft, type Question } from "@/lib/ingest";
import { PROMPT_VERSION, decomposePrompt, decomposeSchema } from "./prompt";

const State = Annotation.Root({
  userId: Annotation<string>,
  sourceId: Annotation<string>,
  source: Annotation<string>,
  aiDrafts: Annotation<Draft[]>, // model output, kept to know which fields are AI-written
  aiKeywords: Annotation<string[][]>, // per draft, raw model keywords
  drafts: Annotation<Draft[]>, // after user answers
  questions: Annotation<Question[]>,
  experienceIds: Annotation<string[]>,
});

const builder = new StateGraph(State)
  .addNode("decompose", async (s) => {
    const out = await getModel().withStructuredOutput(decomposeSchema).invoke(decomposePrompt(s.source));
    const aiDrafts = out.experiences.map(cleanDraft);
    return { aiDrafts, aiKeywords: out.experiences.map((e) => e.keywords), drafts: aiDrafts, questions: buildQuestions(aiDrafts) };
  })
  .addNode("ask", (s) => {
    if (s.questions.length === 0) return {};
    // Node re-runs from the top on resume; everything before interrupt() is deterministic.
    const answers = interrupt<{ questions: Question[] }, Record<string, string>>({ questions: s.questions });
    const { drafts, appendix } = applyAnswers(s.aiDrafts, s.questions, answers);
    return { drafts, source: s.source + appendix };
  })
  .addNode("save", async (s) => {
    const ids = s.drafts.map(() => crypto.randomUUID());
    const prov = s.aiDrafts.flatMap((d, i) =>
      aiFields(d).map((field) => ({ experienceId: ids[i], field, model: MODEL_NAME, promptVersion: PROMPT_VERSION })),
    );
    const claims = s.aiDrafts.flatMap((d, i) => claimsFor(d, s.source).map((c) => ({ ...c, experienceId: ids[i] })));
    const tags = (s.aiKeywords ?? []).flatMap((k, i) =>
      normalizeTags(k).map((t) => ({ ...t, experienceId: ids[i], model: MODEL_NAME, promptVersion: PROMPT_VERSION })),
    );
    // One transaction: source appendix, experiences, provenance, claims, tags.
    await db.batch([
      db.update(sources).set({ content: s.source }).where(eq(sources.id, s.sourceId)),
      db.insert(experiences).values(s.drafts.map((d, i) => ({ ...d, id: ids[i], userId: s.userId, sourceId: s.sourceId }))),
      ...(prov.length ? [db.insert(fieldProvenance).values(prov)] : []),
      ...(claims.length ? [db.insert(numericClaims).values(claims).onConflictDoNothing()] : []),
      ...(tags.length ? [db.insert(experienceTags).values(tags)] : []),
    ]);
    return { experienceIds: ids };
  })
  .addEdge(START, "decompose")
  .addEdge("decompose", "ask")
  .addEdge("ask", "save")
  .addEdge("save", END);

const config = (userId: string, sourceId: string) => ({ configurable: { thread_id: `${userId}:ingest:${sourceId}` } });
const graph = async () => builder.compile({ checkpointer: await getCheckpointer() });

export async function startIngest(userId: string, sourceId: string, source: string) {
  await (await graph()).invoke({ userId, sourceId, source }, config(userId, sourceId));
}

// After a failed run: continue from the last checkpoint (the failed node runs again).
export async function retryIngest(userId: string, sourceId: string) {
  await (await graph()).invoke(null, config(userId, sourceId));
}

export async function resumeIngest(userId: string, sourceId: string, answers: Record<string, string>) {
  await (await graph()).invoke(new Command({ resume: answers }), config(userId, sourceId));
}

export async function getIngestState(userId: string, sourceId: string) {
  const snap = await (await graph()).getState(config(userId, sourceId));
  const pending = snap.tasks.flatMap((t) => t.interrupts).map((i) => i.value as { questions: Question[] })[0];
  return {
    questions: pending?.questions ?? null,
    experienceIds: (snap.values as { experienceIds?: string[] }).experienceIds ?? null,
  };
}
