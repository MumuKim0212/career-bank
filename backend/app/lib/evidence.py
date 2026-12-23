"""Finds the sentence of an experience that is closest to the question and the job requirements. No LLM."""

import re

from app.lib.verify import split_segments


# Pairs of neighbouring letters: Korean particles change the end of a word, so whole words rarely match.
def _pairs(text: str) -> set[str]:
    return {w[i : i + 2] for w in re.findall(r"[0-9a-z가-힣]+", text.lower()) for i in range(len(w) - 1)}


def evidence_sentence(text: str, wanted: list[str]) -> str | None:
    target = _pairs(" ".join(wanted))
    sentences = [s.strip() for s in split_segments(text) if s.strip()]
    best = max(sentences, key=lambda s: len(_pairs(s) & target), default="")
    return best if _pairs(best) & target else None
