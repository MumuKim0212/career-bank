"""Numeric claims: a number with its unit, so "5명" and "5배" stay different claims."""

import re

# re.ASCII keeps \d to 0-9 like the JS original.
_NUMBER_RE = re.compile(
    r"\d[\d,]*(?:\.\d+)?\s*(?:%|퍼센트|배|명|건|개|만|억|천|원|초|ms|분|시간|일|주|개월|년|회|tps|qps|gb|mb|tb|kb|x)?",
    re.IGNORECASE | re.ASCII,
)


def _normalize(s: str) -> str:
    return re.sub(r"[\s,]", "", s).lower()


def extract_numbers(text: str) -> list[str]:
    return list(dict.fromkeys(m.strip() for m in _NUMBER_RE.findall(text)))


# Numbers in `text` that do not appear as a string in any source (whitespace and commas ignored).
# shortcut: "30%" vs "30퍼센트" counts as missing and asks the user; add unit aliases if that gets noisy.
def unsupported_numbers(text: str, sources: list[str]) -> list[str]:
    haystack = [_normalize(s) for s in sources]
    out = []
    for n in extract_numbers(text):
        # Lookbehind stops "30%" matching inside "130%".
        pattern = re.compile(r"(?<![\d.])" + re.escape(_normalize(n)), re.ASCII)
        if not any(pattern.search(s) for s in haystack):
            out.append(n)
    return out
