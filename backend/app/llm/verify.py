from app.lib.mask import mask_contacts
from app.lib.verify import VerifiedClaim, is_grounded, split_segments
from app.llm.model import get_model
from app.llm.prompts import Classified, Item, Verified, classify_prompt, verify_prompt


# One LLM call for the whole text; code then checks every quote against its source.
# Sentences returned with no claims get a second, narrower call: only "reflection" may stay empty.
def verify_text(content: str, sources: list[Item]) -> list[dict]:
    texts = [t for t in (s.strip() for s in split_segments(content)) if t]
    sentences = [{"id": f"s{i}", "text": t} for i, t in enumerate(texts, 1)]
    if not sentences:
        return []
    out = get_model().with_structured_output(Verified).invoke(verify_prompt(sources, sentences))
    by_id = {r.id: [c.model_dump() for c in r.claims] for r in out.results}
    src = {s["id"]: mask_contacts(s["text"]) for s in sources}  # what the model saw, so its quotes match
    empty = [s for s in sentences if by_id.get(s["id"]) == []]
    factual = {s["id"] for s in empty}
    if empty:
        # A call that fails raises, so the caller's retry runs; an id missing from the answer stays factual (unverified).
        cls = get_model().with_structured_output(Classified).invoke(classify_prompt(empty))
        factual -= {r.id for r in cls.results if not r.hasFact}

    def grounded(id: str) -> bool:
        # A sentence the model skipped, or left empty although it states facts, is treated as unverified.
        claims = by_id.get(id)
        return claims is not None and id not in factual and all(is_grounded(VerifiedClaim(**c), src) for c in claims)

    # Key order matches the Next.js rows. User decisions are added to these dicts later.
    return [{"text": s["text"], "claims": by_id.get(s["id"]) or [], "grounded": grounded(s["id"])} for s in sentences]
