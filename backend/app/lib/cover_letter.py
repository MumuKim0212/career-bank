"""Character counting for Korean cover letters. Most forms count "공백 포함"."""

import re
from typing import TypedDict


def char_count(text: str) -> dict[str, int]:
    return {"with_spaces": len(text), "without_spaces": len(re.sub(r"\s", "", text))}


# Below 90% of the limit we tell the user how much is missing instead of padding.
def missing_chars(text: str, limit: int) -> int:
    n = char_count(text)["with_spaces"]
    return limit - n if n < limit * 0.9 else 0


class ClaimForGeneration(TypedDict):
    claim: str
    status: str
    exact_value: str | None


UNVERIFIED = "(미확인 수치)"


# Only correct / exact_value numbers may reach generation; others are masked.
def apply_claims(text: str, claims: list[ClaimForGeneration]) -> str:
    for c in claims:
        if c["status"] == "correct":
            continue
        replacement = c["exact_value"] if c["status"] == "exact_value" and c["exact_value"] else UNVERIFIED
        text = text.replace(c["claim"], replacement)
    return text
