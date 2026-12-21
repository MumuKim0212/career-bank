from app.lib.numbers import extract_numbers, unsupported_numbers


def test_extract_keeps_units_and_dedupes():
    assert extract_numbers("응답 시간 30% 단축, 1,200명 사용, 30% 개선") == ["30%", "1,200명"]


def test_extract_returns_empty_without_numbers():
    assert extract_numbers("결제 모듈을 리팩터링했다") == []


SOURCE = "주문 API 응답 시간을 30 % 줄였고 사용자 1200명이 썼다"


def test_accepts_numbers_present_despite_spacing_and_commas():
    assert unsupported_numbers("응답 시간 30% 단축, 1,200명 사용", [SOURCE]) == []


def test_flags_numbers_not_in_source():
    assert unsupported_numbers("처리량 3배 향상, 응답 시간 30% 단축", [SOURCE]) == ["3배"]


def test_does_not_match_inside_a_longer_number():
    assert unsupported_numbers("200명 사용", [SOURCE]) == ["200명"]


def test_does_not_match_across_different_units():
    assert unsupported_numbers("30배 빨라짐", [SOURCE]) == ["30배"]
