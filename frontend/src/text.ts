import type { CoverLetter } from "./api";

// "2024.03–06": the second year only when it differs.
export function period(start: string | null, end: string | null): string {
  const s = start?.replace("-", ".") ?? "";
  const e = end?.replace("-", ".") ?? "";
  if (!s && !e) return "기간 미입력";
  if (s === e) return s;
  return `${s}–${e.slice(0, 5) === s.slice(0, 5) ? e.slice(5) : e}`;
}

// Cuts a text at the given numbers: every odd part is one of them. "3명" is not found inside "13명".
export function splitNumbers(text: string, numbers: string[]): string[] {
  if (numbers.length === 0) return [text];
  return text.split(new RegExp(`(?<![\\d,.])(${numbers.map((n) => n.replaceAll(".", "\\.")).join("|")})`));
}

// The model sometimes drops the "E:"/"S:" prefix or keeps the brackets, as in _find_source (backend/app/lib/verify.py).
function sourceId(raw: string, selected: string[]) {
  const id = raw.replace(/[[\]\s]/g, "");
  return [...selected, "A:answers"].find((s) => s === id || s.endsWith(`:${id}`));
}

// The answer as rows, one per checked sentence. `starts` is read from the answer itself: a deleted sentence is gone from it.
export function answerRows({ content, verification, selection }: CoverLetter) {
  let at = 0;
  return (verification ?? []).map((v) => {
    const kind = v.decision ? "done" : !v.grounded ? "bad" : v.claims.length > 0 ? "ok" : "none";
    const found = v.decision === "delete" ? -1 : (content ?? "").indexOf(v.text, at);
    const starts = found > 0 && content!.slice(at, found).includes("\n");
    if (found >= 0) at = found + v.text.length;
    // Claims often share a quote: it is shown once.
    const quotes = new Map(v.claims.filter((c) => c.quote).map((c) => [c.quote, sourceId(c.source, selection?.selected ?? [])]));
    return { ...v, kind, starts, quotes: [...quotes] } as const;
  });
}
