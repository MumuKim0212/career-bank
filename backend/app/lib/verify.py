"""Code-side checks around the LLM verifier: sentence splitting and quote matching."""

import re
from dataclasses import dataclass


# Split into segments that join back to the original text exactly. A sentence ends at a newline,
# or at . ! ? followed by whitespace/end (so "3.5배" is not split). Trailing whitespace stays with its segment.
def split_segments(text: str) -> list[str]:
    out: list[str] = []
    start = 0
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        end = ch == "\n" or (ch in ".!?" and (i + 1 == n or text[i + 1].isspace()))
        if not end:
            i += 1
            continue
        j = i + 1
        while j < n and text[j].isspace():
            j += 1
        out.append(text[start:j])
        start = j
        i = j
    if start < n:
        out.append(text[start:])
    return out


def _squash(s: str) -> str:
    return re.sub(r"\s+", "", s)


@dataclass
class VerifiedClaim:
    text: str
    type: str
    source: str
    quote: str
    supported: bool


# Source ids are matched loosely: models sometimes drop the "E:"/"S:" prefix or keep the brackets.
def _find_source(raw: str, sources: dict[str, str]) -> str | None:
    id_ = re.sub(r"[\[\]\s]", "", raw)
    if id_ in sources:
        return sources[id_]
    for key, text in sources.items():
        if key.endswith(f":{id_}"):
            return text
    return None


# A claim is grounded only if the model says supported AND its quote is really in that source (whitespace ignored).
# Models often join several source sentences, sometimes with "..." or "[...]"; then every fragment must be in the source.
def is_grounded(claim: VerifiedClaim, sources: dict[str, str]) -> bool:
    src = _find_source(claim.source, sources)
    if not claim.supported or src is None:
        return False
    body = _squash(src)
    for frag in re.split(r"\[\.{3}\]|\.{3}|…", claim.quote):
        parts = [p for p in (_squash(s) for s in split_segments(frag)) if p]
        if not parts or not all(p in body for p in parts):  # empty fragment = no evidence
            return False
    return True
