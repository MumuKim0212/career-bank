// Re-runs the dataset through the service verifier: all sources in one prompt (tagged by id),
// all sentences shuffled in one call, then the code-side quote check. Writes one predictions file per run.
// usage: node --env-file=.env.local evals/verification/run-gemini.mjs [runs=3] [tag]
// With a tag, files go to results/<tag>/run<N>.json and results/<tag>/summary.json (compare tags with aggregate.mjs).
// CASES=cases-extra.json runs the extra cases (same sources); a tag is then required so the baseline files are not overwritten.
// (--env-file, not loadEnvFile: model.ts reads LLM_MODEL at import time)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { verifyPrompt, verifySchema } from "../../src/llm/verify/prompt.ts";
import { isGrounded } from "../../src/lib/verify.ts";
import { MODEL_NAME, getModel } from "../../src/llm/model.ts";

const dir = new URL("./", import.meta.url);
const json = (f) => JSON.parse(readFileSync(new URL(f, dir), "utf8"));
const { sources } = json("dataset.json");
const { cases } = json(process.env.CASES ?? "dataset.json");
const srcItems = sources.map((s) => ({ id: s.id, text: s.text }));
const srcMap = new Map(srcItems.map((s) => [s.id, s.text]));
const runs = Number(process.argv[2] ?? 3);
const tag = process.argv[3];
if (process.env.CASES && !tag) throw new Error("CASES needs a tag: run-gemini.mjs <runs> <tag>");
if (tag) mkdirSync(new URL(`results/${tag}/`, dir), { recursive: true });

const summary = { model: MODEL_NAME, runs: [] };
for (let r = 1; r <= runs; r++) {
  const shuffled = [...cases].sort(() => Math.random() - 0.5);
  const sentences = shuffled.map((c) => ({ id: c.id, text: c.sentence }));
  const out = await getModel().withStructuredOutput(verifySchema).invoke(verifyPrompt(srcItems, sentences));
  const byId = new Map(out.results.map((x) => [x.id, x.claims]));
  let supported = 0, notInSource = 0;
  const pred = {};
  for (const c of cases) {
    const claims = byId.get(c.id);
    for (const cl of claims ?? []) if (cl.supported) { supported++; if (!isGrounded(cl, srcMap)) notInSource++; }
    pred[c.id] = !(claims !== undefined && claims.every((cl) => isGrounded(cl, srcMap)));
  }
  const file = tag ? `results/${tag}/run${r}.json` : `results/gemini-multisource-run${r}.json`;
  writeFileSync(new URL(file, dir), JSON.stringify(pred, null, 1));
  const raw = Object.fromEntries(cases.filter((c) => pred[c.id]).map((c) => [c.id, byId.get(c.id)]));
  summary.runs.push({ file, flaggedClaims: raw, missingIds: cases.filter((c) => !byId.has(c.id)).length, quoteStats: { supported, notInSource } });
  console.log(`run ${r}: ${file}, supported quotes ${supported}, not in source ${notInSource}`);
}
writeFileSync(new URL(tag ? `results/${tag}/summary.json` : "results/gemini-multisource-summary.json", dir), JSON.stringify(summary, null, 1));
