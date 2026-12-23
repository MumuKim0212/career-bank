"""M8 pilot metrics. Run: uv run python -m app.metrics   (prints per-user emails locally; do not paste the output anywhere public)"""

from sqlalchemy import text

PER_USER = text("""
  select u.email,
    (select count(*)::int from experience e where e."userId" = u.id) as experiences,
    (select count(*)::int from cover_letter c where c."userId" = u.id) as letters,
    (select count(*)::int from cover_letter c where c."userId" = u.id and c."completedAt" is not null) as completed,
    s.flagged, s.decided, s.accepted, f.asked, f.answered
  from "user" u
  cross join lateral (
    select
      count(*) filter (where (v->>'grounded')::boolean = false)::int as flagged,
      count(*) filter (where v->>'decision' is not null)::int as decided,
      count(*) filter (where v->>'decision' in ('delete', 'evidence'))::int as accepted
    from cover_letter c, jsonb_array_elements(coalesce(c.verification, '[]'::jsonb)) v
    where c."userId" = u.id
  ) s
  cross join lateral (
    select count(*)::int as asked, count(*) filter (where f->>'answer' <> '')::int as answered
    from cover_letter c, jsonb_array_elements(coalesce(c."followUp", '[]'::jsonb)) f
    where c."userId" = u.id
  ) f
  order by u.email
""")


def _rate(n: int, d: int) -> float | None:
    return round(n / d, 2) if d else None


def summarize(rows: list[dict], selections: list[dict], best_for_ids: set[str]) -> dict:
    """selections: cover_letter.selection values; best_for_ids: "S:<id>" of stories with a user-written bestFor."""

    def hit(only) -> float | None:
        picked = kept = 0
        for s in selections:
            for id_ in filter(only, s["picked"]):
                picked += 1
                kept += id_ in s["selected"]
        return _rate(kept, picked)

    def total(k: str) -> int:
        return sum(r[k] for r in rows)

    return {
        "users": len(rows),
        "usersWithCompleted": sum(r["completed"] > 0 for r in rows),  # goal: each friend finishes >= 1 real question
        "completedLetters": total("completed"),
        "flaggedSentences": total("flagged"),
        "decided": total("decided"),
        "acceptanceRate": _rate(total("accepted"), total("decided")),  # delete or evidence = flag accepted
        "pickHitRate": hit(lambda _: True),
        "bestForPickHitRate": hit(lambda i: i in best_for_ids),
        "followUpAnswerRate": _rate(total("answered"), total("asked")),  # input friction signal
    }


def load(conn) -> tuple[list[dict], dict]:
    """Per-user rows and the summary; also used by the admin page."""
    rows = [dict(r) for r in conn.execute(PER_USER).mappings()]
    selections = [r[0] for r in conn.execute(text("select selection from cover_letter where selection is not null"))]
    best_for = {f"S:{r[0]}" for r in conn.execute(text('select id from story where "bestFor" is not null'))}
    return rows, summarize(rows, selections, best_for)


if __name__ == "__main__":
    from app.db import engine

    with engine.connect() as conn:
        rows, summary = load(conn)
    for r in rows:
        print(r)
    print(summary)
