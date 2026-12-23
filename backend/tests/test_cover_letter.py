from app.lib.cover_letter import UNVERIFIED, apply_claims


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


def test_apply_claims_leaves_other_numbers_alone():
    claims = [
        {"claim": "3명", "status": "exact_value", "exact_value": "5명"},
        {"claim": "2", "status": "unconfirmed", "exact_value": None},
    ]
    assert apply_claims("13명 중 3명이 2024년에 서버 2 대로", claims) == f"13명 중 5명이 2024년에 서버 {UNVERIFIED} 대로"
