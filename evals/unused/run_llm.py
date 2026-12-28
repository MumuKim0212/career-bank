"""Runs the real recommendation on cases.json and scores /unused with its picks: v5 (A) against v6 (B).

usage (from backend/, key in backend/.env): uv run python ../evals/unused/run_llm.py <runs>
LLM_MODEL picks the model. Each run makes two calls per case (v5 and v6), so 3 runs on 20 cases make 120 calls.

A keeps the v5 prompt and lists every unused tag of the picked experiences. B uses v6 and lists only the keywords
the model tied to a requirement (a story pick falls back to its experience's tags). The pick agreement lines say
whether adding keywords changed which candidates are picked, next to how much v5 already differs from itself.
"""

import os
import sys
from itertools import combinations
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
sys.path.insert(0, str(Path(__file__).parents[2] / "backend"))

from pydantic import BaseModel, Field
from run import DATA, EXPS, STORIES, listed, new_totals, score, summary

from app.config import settings
from app.llm import cover_letter, prompts
from app.llm.model import get_model

MODEL = os.environ.get("LLM_MODEL") or settings.llm_model
KEYWORD_RULE = next(line for line in prompts._RECOMMEND.splitlines() if line.startswith("- keywords"))
V5_SYSTEM = prompts._RECOMMEND.replace(KEYWORD_RULE + "\n", "")
assert KEYWORD_RULE not in V5_SYSTEM


class PickV5(BaseModel):
    id: str = Field(description="후보 id 그대로")
    reason: str = Field(description="이 문항에 맞는 이유 한 문장")
    requirements: list[str] = Field(
        description="이 후보 내용이 실제로 뒷받침하는 공고 요구사항. 목록의 문장 그대로. 없으면 빈 배열"
    )


class RecommendedV5(BaseModel):
    picks: list[PickV5] = Field(description="문항에 가장 잘 맞는 후보 2~3개")


def candidates() -> list[dict]:
    out = []
    for key, e in EXPS.items():
        header = f"제목: {e['title']}\n"
        tags = ", ".join(e["tags"])
        text = header + f"한 일: {e['actions']}\n키워드: {tags}\n"
        out.append({"id": f"E:{key}", "text": text, "facts": e["actions"], "tags": "\n".join(e["tags"])})
        for sid, s in STORIES.items():
            if s["experience"] == key:
                text = header + f"어필 방향: {s['angle']}\n한 일: {s['actions']}\n"
                out.append({"id": f"S:{sid}", "text": text, "facts": s["actions"]})
    return out


def v5(state: dict) -> list[dict]:
    messages = prompts.recommend_prompt(state["question"], state["requirements"], state["candidates"])
    messages = [("system", V5_SYSTEM), *messages[1:]]
    out = get_model(MODEL).with_structured_output(RecommendedV5).invoke(messages)
    ids = [c["id"] for c in state["candidates"]]
    picks = []
    for p in out.picks:
        raw = p.id.strip("[] ")
        id = next((i for i in ids if i == raw or i.endswith(f":{raw}")), None)
        if id:
            picks.append({"id": id, "requirements": [r for r in p.requirements if r in state["requirements"]]})
    return picks[:3]


def v6(state: dict) -> list[dict]:
    picks = cover_letter._recommend(state)["picks"]  # the service's own node: resolve, filter, keywords
    return [{"id": p["id"], "requirements": p["requirements"], **keywords(p)} for p in picks]


def keywords(p: dict) -> dict:
    return {"keywords": p["keywords"]} if p["id"].startswith("E:") else {}


def case_picks(picks: list[dict]) -> list[dict]:  # "E:E3" -> "E3", as in cases.json
    return [{**p, "id": p["id"].split(":", 1)[1]} for p in picks]


def jaccard(a: set, b: set) -> float:
    return len(a & b) / len(a | b) if a | b else 1.0


def agreement(name: str, pairs: list[tuple[set, set]]) -> str:
    same = sum(a == b for a, b in pairs)
    mean = sum(jaccard(a, b) for a, b in pairs) / max(len(pairs), 1)
    return f"{name}: 같은 후보 {same}/{len(pairs)}, 겹침 평균 {mean:.2f}"


def main(runs: int) -> None:
    cover_letter.get_model = lambda *_: get_model(MODEL)
    cands = candidates()
    totals = {"current": new_totals(), "A (v5)": new_totals(), "B (v6)": new_totals()}
    picked: dict[str, dict[str, list[set]]] = {"v5": {}, "v6": {}}
    for r in range(1, runs + 1):
        for c in DATA["cases"]:
            state = {"question": DATA["question"], "requirements": c["requirements"], "candidates": cands}
            a, b = v5(state), v6(state)
            picked["v5"].setdefault(c["id"], []).append({p["id"] for p in a})
            picked["v6"].setdefault(c["id"], []).append({p["id"] for p in b})
            a_picks = [{k: v for k, v in p.items() if k != "keywords"} for p in case_picks(a)]
            line = [f"run{r} {c['id']}"]
            if r == 1:
                line.append("current: " + score(c, listed(c, []), totals["current"]))
            line.append("A: " + score(c, listed(c, a_picks), totals["A (v5)"]))
            line.append("B: " + score(c, listed(c, case_picks(b)), totals["B (v6)"]))
            print(" | ".join(line), flush=True)
    print()
    for m, s in totals.items():
        print(summary(m, s))
    print(f"(model {MODEL}, {runs} runs; A and B are summed over runs, current is one pass)")
    within = {v: [p for runs_ in picked[v].values() for p in combinations(runs_, 2)] for v in ("v5", "v6")}
    across = [(x, y) for c in picked["v5"] for x, y in zip(picked["v5"][c], picked["v6"][c], strict=True)]
    for v, pairs in within.items():
        print(agreement(f"{v} 회차끼리", pairs))
    print(agreement("v5 대 v6 (같은 회차)", across))


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 3)
