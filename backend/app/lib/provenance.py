Values = dict[str, str | None]


# Decide provenance changes when the user saves an experience form.
# Editing an AI field makes it user input (drop provenance); confirming an unchanged draft sets confirmed_at.
# `ai` items are (field, confirmed_at) pairs.
def plan_provenance(
    ai: list[tuple[str, object | None]], before: Values, after: Values, confirm: set[str]
) -> dict[str, list[str]]:
    def changed(f: str) -> bool:
        return (before.get(f) or "") != (after.get(f) or "")

    return {
        "drop": [f for f, _ in ai if changed(f)],
        "confirm": [f for f, confirmed_at in ai if confirmed_at is None and not changed(f) and f in confirm],
    }
