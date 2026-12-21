import { getModel } from "@/llm/model";
import { isGrounded, splitSegments, type VerifiedClaim } from "@/lib/verify";
import { classifyPrompt, classifySchema, verifyPrompt, verifySchema } from "./prompt";

export type VerifiedSentence = {
  text: string;
  grounded: boolean;
  claims: VerifiedClaim[];
  decision?: "delete" | "evidence" | "keep"; // user's choice for ungrounded sentences
  evidence?: string;
};

// One LLM call for the whole text; code then checks every quote against its source.
// Sentences returned with no claims get a second, narrower call: only "reflection" may stay empty.
export async function verifyText(content: string, sources: { id: string; text: string }[]): Promise<VerifiedSentence[]> {
  const sentences = splitSegments(content)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((text, i) => ({ id: `s${i + 1}`, text }));
  if (sentences.length === 0) return [];
  const out = await getModel().withStructuredOutput(verifySchema).invoke(verifyPrompt(sources, sentences));
  const byId = new Map(out.results.map((r) => [r.id, r.claims]));
  const srcMap = new Map(sources.map((s) => [s.id, s.text]));
  const empty = sentences.filter(({ id }) => byId.get(id)?.length === 0);
  const factual = new Set(empty.map((s) => s.id));
  if (empty.length > 0) {
    // A call that fails throws, so the caller's retry runs; an id missing from the answer stays factual (unverified).
    const cls = await getModel().withStructuredOutput(classifySchema).invoke(classifyPrompt(empty));
    for (const r of cls.results) if (!r.hasFact) factual.delete(r.id);
  }
  return sentences.map(({ id, text }) => {
    const claims = byId.get(id);
    // A sentence the model skipped, or left empty although it states facts, is treated as unverified.
    return { text, claims: claims ?? [], grounded: claims !== undefined && !factual.has(id) && claims.every((c) => isGrounded(c, srcMap)) };
  });
}
