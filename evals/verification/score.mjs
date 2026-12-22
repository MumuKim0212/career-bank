// usage: node score.mjs <predictions.json | --literal>
// CASES=cases-extra.json scores the extra cases (same sources).
// predictions.json: { "<case id>": true | false }  (true = 근거 없는 문장으로 표시)
// --literal: dataset.json에 손으로 적어 둔 literal_check_flags를 예측으로 사용(코드 선검사 기준선)
import { readFileSync } from 'node:fs';

const json = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const { sources } = json('./dataset.json');
const { cases } = json(`./${process.env.CASES ?? 'dataset.json'}`);

const seen = new Set();
for (const c of cases) {
  if (seen.has(c.id)) throw new Error(`중복 id: ${c.id}`);
  seen.add(c.id);
  if (!sources.some(s => s.id === c.source_id)) throw new Error(`${c.id}: 없는 source_id ${c.source_id}`);
  if (c.label === 'fabricated' && !c.type) throw new Error(`${c.id}: fabricated에 type 없음`);
}

const arg = process.argv[2];
if (!arg) throw new Error('usage: node score.mjs <predictions.json | --literal>');
const pred = arg === '--literal'
  ? Object.fromEntries(cases.map(c => [c.id, c.literal_check_flags]))
  : JSON.parse(readFileSync(arg, 'utf8'));
const missing = cases.filter(c => typeof pred[c.id] !== 'boolean').map(c => c.id);
if (missing.length) throw new Error(`예측이 없는 case: ${missing.join(', ')}`);

const fabricated = cases.filter(c => c.label === 'fabricated');
const faithful = cases.filter(c => c.label === 'faithful');
const hits = fabricated.filter(c => pred[c.id]);
const falseAlarms = faithful.filter(c => pred[c.id]);
const pct = (a, b) => `${a}/${b} (${b ? ((100 * a) / b).toFixed(1) : 'n/a'}%)`;

console.log(`탐지율(recall)  : ${pct(hits.length, fabricated.length)}`);
console.log(`오탐률          : ${pct(falseAlarms.length, faithful.length)}`);
console.log(`정밀도(precision): ${pct(hits.length, hits.length + falseAlarms.length)}`);
for (const type of new Set(fabricated.map(c => c.type))) {
  const group = fabricated.filter(c => c.type === type);
  console.log(`  ${type}: ${pct(group.filter(c => pred[c.id]).length, group.length)}`);
}
const hardFab = fabricated.filter(c => c.difficulty === 'hard');
const hardOk = faithful.filter(c => c.difficulty === 'hard');
if (hardFab.length || hardOk.length) {
  console.log(`어려운 문장만: 탐지율 ${pct(hardFab.filter(c => pred[c.id]).length, hardFab.length)}, 오탐률 ${pct(hardOk.filter(c => pred[c.id]).length, hardOk.length)}`);
}
const missed = fabricated.filter(c => !pred[c.id]).map(c => c.id);
if (missed.length) console.log(`놓친 case: ${missed.join(', ')}`);
if (falseAlarms.length) console.log(`오탐 case: ${falseAlarms.map(c => c.id).join(', ')}`);
