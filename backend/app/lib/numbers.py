"""Numeric claims: a number with its unit, so "5명" and "5배" stay different claims."""

import re

# A unit that starts with another one comes first ("개월" before "개"). re.ASCII keeps \d to 0-9 like the JS original.
_NUMBER_RE = re.compile(
    r"\d[\d,]*(?:\.\d+)?[십백천만억조]*"
    r"(?:\s*(?:%|퍼센트|배|명|건|개월|개|원|초|ms|분기|분|시간|일|주|년|회|tps|qps|gb|mb|tb|kb|x))?",
    re.IGNORECASE | re.ASCII,
)


def _normalize(s: str) -> str:
    return re.sub(r"[\s,]", "", s).lower()


def extract_numbers(text: str) -> list[str]:
    return list(dict.fromkeys(_NUMBER_RE.findall(text)))


# Numbers in `text` that no source has (whitespace and commas ignored). Whole numbers with their unit are compared, so
# "20" is not found in "2024년".
# shortcut: "30%" vs "30퍼센트" counts as missing and asks the user; add unit aliases if that gets noisy.
def unsupported_numbers(text: str, sources: list[str]) -> list[str]:
    known = {_normalize(n) for s in sources for n in extract_numbers(s)}
    return [n for n in extract_numbers(text) if _normalize(n) not in known]


# Replaces whole numbers: a swap for "3명" leaves "13명" alone.
def swap_numbers(text: str, swaps: dict[str, str]) -> str:
    by_number = {_normalize(old): new for old, new in swaps.items()}
    return _NUMBER_RE.sub(lambda m: by_number.get(_normalize(m.group()), m.group()), text)
