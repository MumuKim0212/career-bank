"""Scores /unused on cases.json without an LLM: the recommendation's picks are written in the cases.

Run from backend/: uv run python ../evals/unused/run.py [cases.json]
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[2] / "backend"))

from app.lib.tech_dictionary import _mentioned, unused_with_reasons

path = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_name("cases.json")
data = json.loads(path.read_text(encoding="utf-8"))
exps, stories = data["experiences"], data["stories"]
all_tags = list(dict.fromkeys(t for e in exps.values() for t in e["tags"]))


def modes(case):
    picks = [{"requirements": p["requirements"], "tags": exps[stories.get(p["id"], p["id"])]["tags"]} for p in case["picks"]]
    return {
        "current": unused_with_reasons(case["requirements"], case["answer"], all_tags, []),
        "A": unused_with_reasons(case["requirements"], case["answer"], all_tags, picks),
    }


totals = {m: {"expected": 0, "hit": 0, "sibling": 0, "noise": 0, "ok": 0, "tags": 0, "max_tags": 0} for m in ("current", "A")}
rows = []
for c in data["cases"]:
    expected = {tuple(p) for p in c["expected"]}
    ok, sibling = {tuple(p) for p in c["ok"]}, {tuple(p) for p in c["sibling"]}
    bad = [t for t, _ in expected if t in _mentioned(c["answer"], [t])]
    assert not bad, f"{c['id']}: expected tag in the answer: {bad}"
    line = [c["id"]]
    for m, found in modes(c).items():
        pairs = {(t, r) for t, rs in found.items() for r in rs}
        s = totals[m]
        s["expected"] += len(expected)
        s["hit"] += len(pairs & expected)
        s["sibling"] += len(pairs & sibling)
        s["ok"] += len(pairs & ok)
        s["noise"] += len(pairs - expected - ok - sibling)
        s["tags"] += len(found)
        s["max_tags"] = max(s["max_tags"], len(found))
        missed = sorted(t for t, r in expected - pairs)
        line.append(
            f"{m}: {len(pairs & expected)}/{len(expected)} 놓침={missed} 헷갈림={sorted(pairs & sibling)} 태그={len(found)}"
        )
    rows.append(" | ".join(line))

print("\n".join(rows))
print()
n = len(data["cases"])
for m, s in totals.items():
    print(
        f"{m}: 맞힘 {s['hit']}/{s['expected']}, 헷갈리는 계열 {s['sibling']}, 관련 없는 쌍 {s['noise']}, "
        f"허용 쌍 {s['ok']}, 사례당 태그 평균 {s['tags'] / n:.1f} 최대 {s['max_tags']}"
    )
