"""What the user said about the numbers of an experience, applied to the text the model writes from."""

from typing import TypedDict

from app.lib.numbers import swap_numbers


class ClaimForGeneration(TypedDict):
    claim: str
    status: str
    exact_value: str | None


UNVERIFIED = "(미확인 수치)"


# Only correct / exact_value numbers may reach generation; others are masked.
def apply_claims(text: str, claims: list[ClaimForGeneration]) -> str:
    swaps = {
        c["claim"]: c["exact_value"] if c["status"] == "exact_value" and c["exact_value"] else UNVERIFIED
        for c in claims
        if c["status"] != "correct"
    }
    return swap_numbers(text, swaps)
