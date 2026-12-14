// M8 metrics. Run: node --env-file=.env.local scripts/metrics.mjs
// Prints per-user rows with emails locally; do not paste the output anywhere public.
import { neon } from "@neondatabase/serverless";

const q = neon(process.env.DATABASE_URL);

const rows = await q`
  select u.email,
    (select count(*)::int from experience e where e."userId" = u.id) as experiences,
    (select count(*)::int from cover_letter c where c."userId" = u.id) as letters,
    (select count(*)::int from cover_letter c where c."userId" = u.id and c."completedAt" is not null) as completed,
    s.flagged, s.decided, s.accepted, f.asked, f.answered
  from "user" u
  cross join lateral (
    select
      count(*) filter (where (v->>'grounded')::boolean = false)::int as flagged,
      count(*) filter (where v->>'decision' is not null)::int as decided,
      count(*) filter (where v->>'decision' in ('delete', 'evidence'))::int as accepted
    from cover_letter c, jsonb_array_elements(coalesce(c.verification, '[]'::jsonb)) v
    where c."userId" = u.id
  ) s
  cross join lateral (
    select count(*)::int as asked, count(*) filter (where f->>'answer' <> '')::int as answered
    from cover_letter c, jsonb_array_elements(coalesce(c."followUp", '[]'::jsonb)) f
    where c."userId" = u.id
  ) f
  order by u.email`;

console.table(rows);
const sum = (k) => rows.reduce((n, r) => n + r[k], 0);
const decided = sum("decided");
console.log({
  users: rows.length,
  usersWithCompleted: rows.filter((r) => r.completed > 0).length, // goal: each friend finishes >= 1 real question
  completedLetters: sum("completed"),
  flaggedSentences: sum("flagged"),
  decided,
  acceptanceRate: decided ? +(sum("accepted") / decided).toFixed(2) : null, // delete or evidence = flag accepted
  followUpAnswerRate: sum("asked") ? +(sum("answered") / sum("asked")).toFixed(2) : null, // input friction signal
});
