"""Runs the verification set with the backend's prompt, model client and quote check.

usage (from backend/, key in backend/.env):
  uv run python ../evals/verification/run_backend.py <runs> <tag>   writes results/<tag>/run<N>.json for aggregate.mjs
CASES=cases-extra.json runs the extra cases. First pass only: the service's second pass for empty claims is not run.
"""

import json
import os
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[2] / "backend"))

from app.lib.verify import VerifiedClaim, is_grounded
from app.llm.model import get_model
from app.llm.prompts import Verified, verify_prompt

HERE = Path(__file__).parent


def load(name: str) -> dict:
    return json.loads((HERE / name).read_text(encoding="utf-8"))


def main(runs: int, tag: str) -> None:
    sources = [{"id": s["id"], "text": s["text"]} for s in load("dataset.json")["sources"]]
    texts = {s["id"]: s["text"] for s in sources}
    cases = load(os.environ.get("CASES", "dataset.json"))["cases"]
    out_dir = HERE / "results" / tag
    out_dir.mkdir(parents=True, exist_ok=True)
    for r in range(1, runs + 1):
        sentences = [{"id": c["id"], "text": c["sentence"]} for c in random.sample(cases, len(cases))]
        out = get_model().with_structured_output(Verified).invoke(verify_prompt(sources, sentences))
        claims = {x.id: [VerifiedClaim(**c.model_dump()) for c in x.claims] for x in out.results}
        # true = flagged as ungrounded
        pred = {c["id"]: not (c["id"] in claims and all(is_grounded(x, texts) for x in claims[c["id"]])) for c in cases}
        (out_dir / f"run{r}.json").write_text(json.dumps(pred, indent=1), encoding="utf-8")
        print(f"run {r}: flagged {sum(pred.values())} of {len(cases)}, missing ids {sum(c['id'] not in claims for c in cases)}")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    main(int(sys.argv[1]), sys.argv[2])
