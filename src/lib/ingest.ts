import type { ExperienceField } from "@/db/schema";
import { unsupportedNumbers } from "./numbers";

export type Draft = Record<ExperienceField, string | null> & { title: string };

// Fields worth one follow-up question when the source does not have them.
export const QUESTION_FIELDS = ["startMonth", "role", "situation", "actions", "results"] as const;
type QuestionField = (typeof QUESTION_FIELDS)[number];
export type Question = { key: string; index: number; field: QuestionField; text: string };

const MONTH_RE = /^\d{4}-\d{2}$/;
const MONTH_FIELDS: ExperienceField[] = ["startMonth", "endMonth"];

const PROMPTS: Record<QuestionField, (title: string) => string> = {
  startMonth: (t) => `'${t}'은(는) 언제 시작했나요?`,
  role: (t) => `'${t}'에서 맡은 역할은 무엇이었나요?`,
  situation: (t) => `'${t}'에서 어떤 문제나 상황이 있었나요?`,
  actions: (t) => `'${t}'에서 직접 한 일은 무엇이었나요?`,
  results: (t) => `'${t}'의 결과는 어땠나요?`,
};

// Clean model output: blank strings to null, invalid months dropped, title always present.
export function cleanDraft(raw: Partial<Record<ExperienceField, string | null>>): Draft {
  const d = {} as Record<ExperienceField, string | null>;
  for (const f of ["title", "organization", "project", "startMonth", "endMonth", "role", "situation", "actions", "results"] as const) {
    const v = raw[f]?.trim() || null;
    d[f] = MONTH_FIELDS.includes(f) && v && !MONTH_RE.test(v) ? null : v;
  }
  return { ...d, title: d.title || "제목 없음" };
}

export function buildQuestions(drafts: Draft[]): Question[] {
  return drafts.flatMap((d, index) =>
    QUESTION_FIELDS.filter((f) => !d[f]).map((field) => ({ key: `${index}:${field}`, index, field, text: PROMPTS[field](d.title) })),
  );
}

// Answers are user input: they fill blanks only and are appended to the source as originals.
export function applyAnswers(drafts: Draft[], questions: Question[], answers: Record<string, string>) {
  const next = drafts.map((d) => ({ ...d }));
  const lines: string[] = [];
  for (const q of questions) {
    const a = answers[q.key]?.trim();
    if (!a || (q.field === "startMonth" && !MONTH_RE.test(a))) continue;
    next[q.index][q.field] = a;
    lines.push(`Q: ${q.text}\nA: ${a}`);
  }
  return { drafts: next, appendix: lines.length ? `\n\n[추가 답변]\n${lines.join("\n")}` : "" };
}

// Fields the AI filled (non-null in the model output) get provenance.
export function aiFields(draft: Draft): ExperienceField[] {
  return (Object.keys(draft) as ExperienceField[]).filter((f) => draft[f] !== null);
}

// Numbers in AI-written text fields that the source does not contain verbatim.
export function claimsFor(draft: Draft, source: string) {
  return aiFields(draft)
    .filter((f) => !MONTH_FIELDS.includes(f))
    .flatMap((field) => unsupportedNumbers(draft[field]!, [source]).map((claim) => ({ field, claim })));
}
