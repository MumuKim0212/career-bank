// Numeric claims: a number with its unit, so "5명" and "5배" stay different claims.
const NUMBER_RE =
  /\d[\d,]*(?:\.\d+)?\s*(?:%|퍼센트|배|명|건|개|만|억|천|원|초|ms|분|시간|일|주|개월|년|회|tps|qps|gb|mb|tb|kb|x)?/gi;

const normalize = (s: string) => s.replace(/[\s,]/g, "").toLowerCase();

export function extractNumbers(text: string): string[] {
  return [...new Set((text.match(NUMBER_RE) ?? []).map((m) => m.trim()))];
}

// Numbers in `text` that do not appear as a string in any source (whitespace and commas ignored).
// shortcut: "30%" vs "30퍼센트" counts as missing and asks the user; add unit aliases if that gets noisy.
export function unsupportedNumbers(text: string, sources: string[]): string[] {
  const haystack = sources.map(normalize);
  return extractNumbers(text).filter((n) => {
    // Lookbehind stops "30%" matching inside "130%".
    const re = new RegExp(`(?<![\\d.])${normalize(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    return !haystack.some((s) => re.test(s));
  });
}
