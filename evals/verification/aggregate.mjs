// usage: node aggregate.mjs <results dir>               per-run numbers, min/median/max, cases missed or flagged most often
//        node aggregate.mjs <before dir> <after dir>     the same, then the "not worse" verdict
// Rule (fixed before looking at the numbers): after's median detection >= before's minimum detection,
// and after's median false alarms <= before's maximum false alarms.
// Worst run: after's minimum detection >= before's minimum over non-collapsed runs (at least half detected).
// CASES=cases-extra.json aggregates runs of the extra cases.
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const { cases } = JSON.parse(readFileSync(new URL(`./${process.env.CASES ?? "dataset.json"}`, import.meta.url), "utf8"));
const fabricated = cases.filter((c) => c.label === "fabricated");
const faithful = cases.filter((c) => c.label === "faithful");

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export function load(dir) {
  const runs = readdirSync(dir)
    .filter((f) => /^run\d+\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")));
  // A missing id would silently count as "not flagged", e.g. when CASES does not match the runs.
  if (runs.some((p) => cases.some((c) => typeof p[c.id] !== "boolean"))) throw new Error(`${dir}: predictions do not match the cases`);
  const detected = runs.map((p) => fabricated.filter((c) => p[c.id]).length);
  const falseAlarms = runs.map((p) => faithful.filter((c) => p[c.id]).length);
  // Per case: how many runs got it wrong (missed a fabricated sentence / flagged a faithful one).
  const wrong = Object.fromEntries(
    cases.map((c) => [c.id, runs.filter((p) => (c.label === "fabricated" ? !p[c.id] : p[c.id])).length]),
  );
  return { runs: runs.length, detected, falseAlarms, wrong };
}

export function verdict(before, after) {
  const healthy = before.detected.filter((n) => n >= fabricated.length / 2);
  return (
    median(after.detected) >= Math.min(...before.detected) &&
    median(after.falseAlarms) <= Math.max(...before.falseAlarms) &&
    Math.min(...after.detected) >= Math.min(...healthy)
  );
}

function show(name, r) {
  const range = (xs) => `${Math.min(...xs)} / ${median(xs)} / ${Math.max(...xs)}`;
  console.log(`${name} (${r.runs}회)`);
  console.log(`  탐지(최소/중앙/최대) ${range(r.detected)} of ${fabricated.length}   회차별: ${r.detected.join(" ")}`);
  console.log(`  오탐(최소/중앙/최대) ${range(r.falseAlarms)} of ${faithful.length}   회차별: ${r.falseAlarms.join(" ")}`);
  const bad = Object.entries(r.wrong).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  console.log(`  틀린 문장(횟수): ${bad.map(([id, n]) => `${id}×${n}`).join(", ") || "없음"}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [a, b] = process.argv.slice(2);
  if (!a) throw new Error("usage: node aggregate.mjs <results dir> [<after dir>]");
  const before = load(a);
  show(a, before);
  if (b) {
    const after = load(b);
    show(b, after);
    console.log(verdict(before, after) ? "판정: 나빠지지 않음" : "판정: 나빠짐(규칙 위반)");
  }
}
