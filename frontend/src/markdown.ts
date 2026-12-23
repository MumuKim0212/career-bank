import type { ExperienceField } from "./api";

export type Draft = Record<ExperienceField, string>;

// Written into the user's files: renaming one makes older files unreadable.
export const LABELS: Record<Exclude<ExperienceField, "title">, string> = {
  organization: "소속",
  project: "프로젝트",
  startMonth: "시작",
  endMonth: "종료",
  role: "역할",
  situation: "문제·배경",
  actions: "내가 한 일",
  results: "결과",
};
const FIELDS = Object.entries(LABELS) as [keyof typeof LABELS, string][];
const HEADING = /^(#{2,3})(?:\s+(.*))?$/;

// "## title" starts an experience, "### field" a field. A line of the user's own text that looks like either gets a backslash.
export function toMarkdown(items: Record<ExperienceField, string | null>[]): string {
  const escape = (text: string) =>
    text
      .split("\n")
      .map((line) => (/^\\*#{2,3}(\s|$)/.test(line) ? `\\${line}` : line))
      .join("\n");
  return items
    .map((e) =>
      [
        `## ${(e.title ?? "").replace(/\s+/g, " ")}`,
        ...FIELDS.flatMap(([f, label]) => (e[f] ? [`### ${label}`, escape(e[f])] : [])),
      ].join("\n\n"),
    )
    .join("\n\n")
    .concat("\n");
}

// Text without a known field name goes to 문제·배경 instead of being dropped. `skipped` is the text before the first title.
export function parseMarkdown(text: string): { items: Draft[]; skipped: string } {
  const items: Draft[] = [];
  let skipped = "";
  let field: keyof typeof LABELS = "situation";
  for (const line of text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n")) {
    const [, level, name = ""] = HEADING.exec(line) ?? [];
    if (level === "##") {
      items.push({ title: name, organization: "", project: "", startMonth: "", endMonth: "", role: "", situation: "", actions: "", results: "" });
      field = "situation";
      continue;
    }
    const item = items.at(-1);
    if (!item) {
      skipped += `${line}\n`;
      continue;
    }
    if (level) {
      const known = FIELDS.find(([, label]) => label === name.trim());
      field = known?.[0] ?? "situation";
      if (known) continue;
    }
    item[field] += `${line.replace(/^\\(?=\\*#{2,3}(\s|$))/, "")}\n`;
  }
  for (const item of items) for (const f of Object.keys(item) as ExperienceField[]) item[f] = item[f].trim();
  return { items, skipped: skipped.trim() };
}

// What the server would refuse, in words the user can act on.
export function problems(items: Draft[]): string[] {
  return items.flatMap((e, i) => {
    const name = e.title ? `'${e.title}'` : `${i + 1}번째 경험`;
    return [
      ...(e.title ? [] : [`${name}의 제목이 비어 있습니다.`]),
      ...(["startMonth", "endMonth"] as const)
        .filter((f) => e[f] && !/^\d{4}-\d{2}$/.test(e[f]))
        .map((f) => `${name}의 ${LABELS[f]}은 2024-03처럼 적어 주세요.`),
      ...FIELDS.filter(([f]) => e[f].length > 10_000).map(([, label]) => `${name}의 ${label} 칸이 10,000자를 넘습니다.`),
    ];
  });
}
