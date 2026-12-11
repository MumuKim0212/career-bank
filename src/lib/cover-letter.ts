// Character counting for Korean cover letters. Most forms count "공백 포함".
export function charCount(text: string) {
  return { withSpaces: [...text].length, withoutSpaces: [...text.replace(/\s/g, "")].length };
}

// Below 90% of the limit we tell the user how much is missing instead of padding.
export function missingChars(text: string, limit: number) {
  const n = charCount(text).withSpaces;
  return n < limit * 0.9 ? limit - n : 0;
}

export type ClaimForGeneration = { claim: string; status: string; exactValue: string | null };

export const UNVERIFIED = "(미확인 수치)";

// Only correct / exact_value numbers may reach generation; others are masked.
export function applyClaims(text: string, claims: ClaimForGeneration[]) {
  return claims.reduce((t, c) => {
    if (c.status === "correct") return t;
    const replacement = c.status === "exact_value" && c.exactValue ? c.exactValue : UNVERIFIED;
    return t.split(c.claim).join(replacement);
  }, text);
}
