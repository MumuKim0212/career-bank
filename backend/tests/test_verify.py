from dataclasses import replace

from app.lib.verify import VerifiedClaim, is_grounded, split_segments


def test_split_segments_joins_back_exactly():
    text = "응답이 3.5배 빨라졌습니다. 장애가 없었다!\n\n두 번째 문단입니다"
    segs = split_segments(text)
    assert [s.strip() for s in segs] == ["응답이 3.5배 빨라졌습니다.", "장애가 없었다!", "두 번째 문단입니다"]
    assert "".join(segs) == text


SOURCES = {"E:1": "p95 응답시간이 820ms에서\n310ms로 줄었다."}
CLAIM = VerifiedClaim(text="", type="수치", source="E:1", quote="820ms에서 310ms로", supported=True)


def test_accepts_quote_in_named_source_ignoring_whitespace():
    assert is_grounded(CLAIM, SOURCES)


def test_rejects_unsupported_empty_altered_or_wrongly_attributed():
    assert not is_grounded(replace(CLAIM, supported=False), SOURCES)
    assert not is_grounded(replace(CLAIM, quote=""), SOURCES)
    assert not is_grounded(replace(CLAIM, quote="820ms에서 210ms로"), SOURCES)
    assert not is_grounded(replace(CLAIM, source="E:2"), SOURCES)


def test_finds_source_when_prefix_dropped_or_brackets_kept():
    assert is_grounded(replace(CLAIM, source="1"), SOURCES)
    assert is_grounded(replace(CLAIM, source="[E:1]"), SOURCES)
    assert not is_grounded(replace(CLAIM, source="2"), SOURCES)


def test_checks_each_sentence_of_a_stitched_quote():
    two = {"E:1": "A를 했다. 중간 문장. B가 줄었다."}
    assert is_grounded(replace(CLAIM, quote="A를 했다. B가 줄었다."), two)
    assert not is_grounded(replace(CLAIM, quote="A를 했다. C가 줄었다."), two)


def test_checks_each_fragment_of_an_ellipsis_joined_quote():
    assert is_grounded(replace(CLAIM, quote="p95 응답시간이 ... 310ms로 줄었다."), SOURCES)
    assert not is_grounded(replace(CLAIM, quote="p95 응답시간이 ... 210ms로 줄었다."), SOURCES)
    assert is_grounded(replace(CLAIM, quote="p95 응답시간이 [...] 310ms로"), SOURCES)
    assert not is_grounded(replace(CLAIM, quote="p95 응답시간이 ..."), SOURCES)
