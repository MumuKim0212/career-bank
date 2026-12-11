// Code-side checks around the LLM verifier: sentence splitting and quote matching.

// Split into segments that join back to the original text exactly. A sentence ends at a newline,
// or at . ! ? followed by whitespace/end (so "3.5배" is not split). Trailing whitespace stays with its segment.
export function splitSegments(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const end = text[i] === "\n" || (/[.!?]/.test(text[i]) && (i + 1 === text.length || /\s/.test(text[i + 1])));
    if (!end) continue;
    let j = i + 1;
    while (j < text.length && /\s/.test(text[j])) j++;
    out.push(text.slice(start, j));
    start = j;
    i = j - 1;
  }
  if (start < text.length) out.push(text.slice(start));
  return out;
}

const squash = (s: string) => s.replace(/\s+/g, "");

export type VerifiedClaim = { text: string; type: string; source: string; quote: string; supported: boolean };

// A claim is grounded only if the model says supported AND its quote is really in that source (whitespace ignored).
// Models often join several source sentences, sometimes with "..." or "[...]"; then every fragment must be in the source.
export function isGrounded(claim: VerifiedClaim, sources: Map<string, string>) {
  const src = sources.get(claim.source);
  if (!claim.supported || src === undefined) return false;
  const body = squash(src);
  return claim.quote.split(/\[\.{3}\]|\.{3}|…/).every((frag) => {
    const parts = splitSegments(frag).map(squash).filter(Boolean);
    return parts.length > 0 && parts.every((p) => body.includes(p)); // empty fragment = no evidence
  });
}
