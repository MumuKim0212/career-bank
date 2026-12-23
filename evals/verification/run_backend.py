"""Runs the verification set through the service's verify_text: both passes and the quote check.

usage (from backend/, key in backend/.env):
  uv run python ../evals/verification/run_backend.py <runs> <tag>   writes results/<tag>/run<N>.json for aggregate.mjs
                                                                    and stats.json (model, calls, tokens, seconds per run)
CASES=cases-extra.json runs the extra cases. LLM_MODEL picks the model.
"""

import json
import os
import random
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[2] / "backend"))

from langchain_core.callbacks import get_usage_metadata_callback

from app.app_settings import current_model
from app.llm import verify
from app.llm.model import get_model

HERE = Path(__file__).parent


def load(name: str) -> dict:
    return json.loads((HERE / name).read_text(encoding="utf-8"))


def predict(sources: list[dict], cases: list[dict]) -> dict[str, bool]:
    order = random.sample(cases, len(cases))
    results = verify.verify_text("\n".join(c["sentence"] for c in order), sources)
    flagged = {c["id"]: not r["grounded"] for c, r in zip(order, results, strict=True)}  # strict: one sentence per case
    return {c["id"]: flagged[c["id"]] for c in cases}


def main(runs: int, tag: str) -> None:
    sources = [{"id": s["id"], "text": s["text"]} for s in load("dataset.json")["sources"]]
    cases = load(os.environ.get("CASES", "dataset.json"))["cases"]
    out_dir = HERE / "results" / tag
    out_dir.mkdir(parents=True, exist_ok=True)
    calls = 0

    def counted():
        nonlocal calls
        calls += 1
        return get_model()

    verify.get_model = counted
    stats = []
    for r in range(1, runs + 1):
        calls, failed, start = 0, 0, time.monotonic()
        with get_usage_metadata_callback() as usage:
            while True:
                try:
                    pred = predict(sources, cases)
                    break
                except Exception as e:  # the service retries a failed step too
                    failed += 1
                    print(f"run {r}: attempt {failed} failed, {type(e).__name__}", flush=True)
                    if failed == 3:
                        raise
                    calls, start = 0, time.monotonic() + 5
                    time.sleep(5)
        used = usage.usage_metadata.values()
        stats.append({
            "run": r, "model": current_model(), "calls": calls, "failedAttempts": failed, "seconds": round(time.monotonic() - start, 1),
            "inputTokens": sum(u["input_tokens"] for u in used), "outputTokens": sum(u["output_tokens"] for u in used),
        })  # fmt: skip
        (out_dir / f"run{r}.json").write_text(json.dumps(pred, indent=1), encoding="utf-8")
        (out_dir / "stats.json").write_text(json.dumps(stats, indent=1), encoding="utf-8")
        print(f"run {r}: flagged {sum(pred.values())} of {len(cases)}, {stats[-1]}", flush=True)


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(int(sys.argv[1]), sys.argv[2])
