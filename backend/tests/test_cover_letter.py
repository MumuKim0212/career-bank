from app.lib.cover_letter import UNVERIFIED, apply_claims, char_count, missing_chars


def test_char_count_with_and_without_whitespace():
    assert char_count("가나 다\n라") == {"with_spaces": 6, "without_spaces": 4}


def test_missing_chars_only_below_90_percent():
    assert missing_chars("가" * 80, 100) == 20
    assert missing_chars("가" * 90, 100) == 0


def test_apply_claims_keeps_correct_swaps_exact_masks_rest():
    text = "동시 접속 5천 명, 응답 30% 개선, 장애 0건"
    claims = [
        {"claim": "5천 명", "status": "correct", "exact_value": None},
        {"claim": "30%", "status": "exact_value", "exact_value": "28%"},
        {"claim": "0건", "status": "unconfirmed", "exact_value": None},
    ]
    assert apply_claims(text, claims) == f"동시 접속 5천 명, 응답 28% 개선, 장애 {UNVERIFIED}"


def test_apply_claims_masks_narrative_only_and_unknown():
    out = apply_claims("30% 개선", [{"claim": "30%", "status": "narrative_only", "exact_value": None}])
    assert out == f"{UNVERIFIED} 개선"
