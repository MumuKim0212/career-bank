"""Scores /unused on cases.json without an LLM: the recommendation's picks are written in the cases.

Run from backend/: uv run python ../evals/unused/run.py
Compares the name match alone ("current") with the name match plus every unused tag of the picked experiences ("A").
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[2] / "backend"))

from app.lib.tech_dictionary import _mentioned, unused_with_reasons

HERE = Path(__file__).parent
DATA = json.loads((HERE / "cases.json").read_text(encoding="utf-8"))
EXPS, STORIES = DATA["experiences"], DATA["stories"]
ALL_TAGS = list(dict.fromkeys(t for e in EXPS.values() for t in e["tags"]))


def experience_of(id: str) -> str:
    return STORIES[id]["experience"] if id in STORIES else id


# picks: [{"id", "requirements", "keywords"?}]; keywords narrow an experience pick's tags, as /unused does.
def listed(case: dict, picks: list[dict]) -> dict[str, list[str]]:
    out = []
    for p in picks:
        tags = EXPS[experience_of(p["id"])]["tags"]
        if "keywords" in p:
            tags = [t for t in tags if t in p["keywords"]]
        out.append({"requirements": p["requirements"], "tags": tags})
    return unused_with_reasons(case["requirements"], case["answer"], ALL_TAGS, out)


def new_totals() -> dict:
    return {"expected": 0, "hit": 0, "sibling": 0, "noise": 0, "ok": 0, "tags": 0, "max_tags": 0, "cases": 0}


# Adds one case to totals and returns a line for it.
def score(case: dict, found: dict[str, list[str]], s: dict) -> str:
    expected = {tuple(p) for p in case["expected"]}
    ok, sibling = {tuple(p) for p in case["ok"]}, {tuple(p) for p in case["sibling"]}
    bad = [t for t, _ in expected if t in _mentioned(case["answer"], [t])]
    assert not bad, f"{case['id']}: expected tag in the answer: {bad}"
    pairs = {(t, r) for t, rs in found.items() for r in rs}
    s["cases"] += 1
    s["expected"] += len(expected)
    s["hit"] += len(pairs & expected)
    s["sibling"] += len(pairs & sibling)
    s["ok"] += len(pairs & ok)
    s["noise"] += len(pairs - expected - ok - sibling)
    s["tags"] += len(found)
    s["max_tags"] = max(s["max_tags"], len(found))
    missed = sorted(t for t, _ in expected - pairs)
    return f"{len(pairs & expected)}/{len(expected)} 놓침={missed} 헷갈림={sorted(pairs & sibling)} 태그={len(found)}"


def summary(name: str, s: dict) -> str:
    return (
        f"{name}: 맞힘 {s['hit']}/{s['expected']}, 헷갈리는 계열 {s['sibling']}, 관련 없는 쌍 {s['noise']}, "
        f"허용 쌍 {s['ok']}, 사례당 태그 평균 {s['tags'] / max(s['cases'], 1):.1f} 최대 {s['max_tags']}"
    )


def main() -> None:
    totals = {"current": new_totals(), "A": new_totals()}
    for c in DATA["cases"]:
        line = [c["id"], "current: " + score(c, listed(c, []), totals["current"])]
        line.append("A: " + score(c, listed(c, c["picks"]), totals["A"]))
        print(" | ".join(line))
    print()
    for m, s in totals.items():
        print(summary(m, s))


if __name__ == "__main__":
    main()
