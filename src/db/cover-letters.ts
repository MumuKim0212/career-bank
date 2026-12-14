import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { coverLetters, experiences, experienceTags, numericClaims, stories } from "@/db/schema";
import { applyClaims } from "@/lib/cover-letter";

export type Candidate = { id: string; label: string; text: string };

export function listCoverLetters(userId: string) {
  return db
    .select({ id: coverLetters.id, question: coverLetters.question, content: coverLetters.content })
    .from(coverLetters)
    .where(eq(coverLetters.userId, userId))
    .orderBy(desc(coverLetters.createdAt));
}

export async function getCoverLetter(userId: string, id: string) {
  const [row] = await db.select().from(coverLetters).where(and(eq(coverLetters.id, id), eq(coverLetters.userId, userId)));
  return row ?? null;
}

const line = (label: string, v: string | null | undefined) => (v ? `${label}: ${v}\n` : "");

// Everything generation may use: experiences (unusable numbers masked) and complete stories.
// Draft stories (no actions) are excluded here, so they never reach recommendation or conversion.
export async function loadCandidates(userId: string): Promise<Candidate[]> {
  const exps = await db.select().from(experiences).where(eq(experiences.userId, userId));
  if (exps.length === 0) return [];
  const ids = exps.map((e) => e.id);
  const [claims, tags, storyRows] = await Promise.all([
    db.select().from(numericClaims).where(inArray(numericClaims.experienceId, ids)),
    db.select().from(experienceTags).where(inArray(experienceTags.experienceId, ids)),
    db.select().from(stories).where(and(eq(stories.userId, userId), isNotNull(stories.actions))),
  ]);

  const out: Candidate[] = [];
  for (const e of exps) {
    const masked = (f: "title" | "role" | "situation" | "actions" | "results") =>
      e[f] && applyClaims(e[f], claims.filter((c) => c.experienceId === e.id && c.field === f));
    const keywords = tags
      .filter((t) => t.experienceId === e.id)
      .map((t) => (t.important ? `${t.name}(중요)` : t.name))
      .join(", ");
    const header =
      line("제목", masked("title")) +
      line("프로젝트", e.project) +
      line("소속", e.organization) +
      line("기간", e.startMonth || e.endMonth ? `${e.startMonth ?? ""}~${e.endMonth ?? ""}` : null) +
      line("역할", masked("role"));
    out.push({
      id: `E:${e.id}`,
      label: e.title,
      text: header + line("문제·배경", masked("situation")) + line("한 일", masked("actions")) + line("결과", masked("results")) + line("키워드", keywords),
    });
    for (const s of storyRows.filter((s) => s.experienceId === e.id)) {
      out.push({
        id: `S:${s.id}`,
        label: `${e.title} — ${s.angle}`,
        text: header + line("어필 방향", s.angle) + line("문제·배경", s.situation) + line("한 일", s.actions) + line("결과", s.results) + line("맞는 문항", s.bestFor),
      });
    }
  }
  return out;
}
