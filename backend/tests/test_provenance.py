from datetime import datetime

from app.lib.provenance import plan_provenance

AI = [("role", None), ("results", None), ("actions", datetime(2026, 1, 1))]
BEFORE = {"role": "백엔드 리드", "results": "지연 30% 감소", "actions": "캐시 도입"}


def test_drops_edited_ai_fields_including_confirmed_ones():
    after = {**BEFORE, "role": "백엔드 개발", "actions": "Redis 캐시 도입"}
    assert plan_provenance(AI, BEFORE, after, set()) == {"drop": ["role", "actions"], "confirm": []}


def test_confirms_only_unchanged_unconfirmed_drafts_the_user_ticked():
    after = {**BEFORE, "role": "백엔드 개발"}
    plan = plan_provenance(AI, BEFORE, after, {"role", "results", "actions"})
    assert plan == {"drop": ["role"], "confirm": ["results"]}


def test_none_and_empty_string_are_the_same_value():
    assert plan_provenance(AI, {"role": None}, {"role": ""}, set())["drop"] == []
