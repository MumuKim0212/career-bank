import { getModel } from "@/llm/model";
import { isGrounded, splitSegments, type VerifiedClaim } from "@/lib/verify";
import { verifyPrompt, verifySchema } from "./prompt";

export type VerifiedSentence = {
  text: string;
  grounded: boolean;
  claims: VerifiedClaim[];
  decision?: "delete" | "evidence" | "keep"; // user's choice for ungrounded sentences
  evidence?: string;
};

// One LLM call for the whole text; code then checks every quote against its source.
export async function verifyText(content: string, sources: { id: string; text: string }[]): Promise<VerifiedSentence[]> {
  const sentences = splitSegments(content)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((text, i) => ({ id: `s${i + 1}`, text }));
  if (sentences.length === 0) return [];
  const out = await getModel().withStructuredOutput(verifySchema).invoke(verifyPrompt(sources, sentences));
  const byId = new Map(out.results.map((r) => [r.id, r.claims]));
  const srcMap = new Map(sources.map((s) => [s.id, s.text]));
  return sentences.map(({ id, text }) => {
    const claims = byId.get(id);
    // A sentence the model skipped is treated as unverified.
    return { text, claims: claims ?? [], grounded: claims !== undefined && claims.every((c) => isGrounded(c, srcMap)) };
  });
}
