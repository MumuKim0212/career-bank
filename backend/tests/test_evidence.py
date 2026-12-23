from app.lib.evidence import evidence_sentence

TEXT = "3개월간 일했다. 주문 쿼리에 인덱스를 추가했다.\n응답시간이 310ms로 줄었다."


def test_picks_the_sentence_that_overlaps_most():
    assert evidence_sentence(TEXT, ["쿼리 튜닝", "인덱스 설계"]) == "주문 쿼리에 인덱스를 추가했다."
    assert evidence_sentence(TEXT, ["응답시간을 줄인 경험"]) == "응답시간이 310ms로 줄었다."


def test_no_overlap_gives_no_sentence():
    assert evidence_sentence(TEXT, ["디자인"]) is None
    assert evidence_sentence("", ["인덱스"]) is None
