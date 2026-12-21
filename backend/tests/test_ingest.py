from app.lib.ingest import (
    ai_fields,
    apply_answers,
    build_questions,
    claims_for,
    clean_draft,
)

DRAFT = clean_draft(
    {"title": "주문 API 개선", "startMonth": "2024.03", "role": " ", "actions": "캐시 도입으로 응답 40% 단축", "results": None}
)


def test_clean_draft_nulls_blanks_and_invalid_months_keeps_a_title():
    assert DRAFT["startMonth"] is None
    assert DRAFT["role"] is None
    assert clean_draft({"title": ""})["title"] == "제목 없음"


def test_asks_once_for_each_missing_key_field():
    assert [q.field for q in build_questions([DRAFT])] == ["startMonth", "role", "situation", "results"]


def test_apply_answers_fills_blanks_skips_empty_and_invalid_months():
    questions = build_questions([DRAFT])
    drafts, appendix = apply_answers([DRAFT], questions, {"0:startMonth": "작년 봄", "0:role": "백엔드 개발", "0:results": ""})
    assert drafts[0]["startMonth"] is None and drafts[0]["role"] == "백엔드 개발" and drafts[0]["results"] is None
    assert "A: 백엔드 개발" in appendix
    assert "작년 봄" not in appendix


def test_no_appendix_without_answers():
    assert apply_answers([DRAFT], build_questions([DRAFT]), {})[1] == ""


def test_ai_fields_only_those_the_model_filled():
    assert ai_fields(DRAFT) == ["title", "actions"]


def test_claims_for_flags_numbers_missing_from_source():
    assert claims_for(DRAFT, "주문 API에 캐시를 도입했다") == [{"field": "actions", "claim": "40%"}]
    assert claims_for(DRAFT, "캐시로 응답을 40 % 줄였다") == []
