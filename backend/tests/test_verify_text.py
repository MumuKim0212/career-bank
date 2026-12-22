import pytest

from app.llm.verify import verify_text
from tests.fake_llm import install

SOURCES = [{"id": "S1", "text": "주문 API 응답 시간을 3.5배 줄였다. 캐시 설정은 팀원이 맡았다."}]
TEXT = "주문 API 응답 시간을 3.5배 줄였습니다. 팀 리더로서 전체를 이끌었습니다. 협업의 중요성을 배웠습니다."
OK = {"text": "3.5배", "type": "수치", "source": "S1", "quote": "주문 API 응답 시간을 3.5배 줄였다.", "supported": True}
EMPTY = {"results": [{"id": "s1", "claims": [OK]}, {"id": "s2", "claims": []}, {"id": "s3", "claims": []}]}


@pytest.fixture
def llm(monkeypatch):
    return install(monkeypatch)


def grounded():
    return [v["grounded"] for v in verify_text(TEXT, SOURCES)]


def test_empty_claims_that_state_facts_are_flagged_and_reflection_is_kept(llm):
    llm.queue("Verified", EMPTY)
    llm.queue("Classified", {"results": [{"id": "s2", "hasFact": True}, {"id": "s3", "hasFact": False}]})
    assert grounded() == [True, False, True]
    assert "S1" not in str(llm.calls[1])  # only the empty sentences, no sources


def test_an_id_missing_from_the_classifier_answer_is_unverified(llm):
    llm.queue("Verified", EMPTY)
    llm.queue("Classified", {"results": [{"id": "s3", "hasFact": False}]})
    assert grounded() == [True, False, True]


def test_a_failing_classifier_raises(llm):
    llm.queue("Verified", EMPTY)
    llm.queue("Classified", RuntimeError("boom"))
    with pytest.raises(RuntimeError, match="boom"):
        grounded()


def test_no_second_call_without_empty_sentences_and_a_skipped_sentence_is_flagged(llm):
    bad = {**OK, "supported": False, "source": "", "quote": ""}
    llm.queue("Verified", {"results": [{"id": "s1", "claims": [OK]}, {"id": "s2", "claims": [bad]}]})
    assert grounded() == [True, False, False]
    assert llm.kinds() == ["Verified"]


def test_a_quote_with_a_masked_contact_still_matches_its_source(llm):
    claim = {**OK, "quote": "고객 문의를 (전화번호)로 받았다"}
    llm.queue("Verified", {"results": [{"id": "s1", "claims": [claim]}]})
    sources = [{"id": "S1", "text": "고객 문의를 02-123-4567로 받았다."}]
    assert [v["grounded"] for v in verify_text("전화 문의를 맡았습니다.", sources)] == [True]
