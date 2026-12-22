import json
import time
from pathlib import Path

import pytest

from app.lib.mask import mask_contacts


@pytest.mark.parametrize(
    "phone",
    [
        "010-1234-5678", "01012345678", "010 1234 5678", "010.1234.5678", "010 - 1234 - 5678", "010)1234-5678", "011-123-4567",
        "+82 10-1234-5678", "+82-10-1234-5678", "+821012345678", "+82 (0)10 1234 5678", "82-10-1234-5678", "010–1234–5678",
        "02-123-4567", "(02) 1234-5678", "031-123-4567", "070-1234-5678", "0507-1234-5678", "+82-2-123-4567",
    ],
)  # fmt: skip
def test_phone_numbers_are_masked(phone):
    assert mask_contacts(f"연락처: {phone}, 서울") == "연락처: (전화번호), 서울"
    assert mask_contacts(f"T.{phone}입니다") == "T.(전화번호)입니다"


@pytest.mark.parametrize("email", ["a@example.com", "kim.min-su+job@mail.example.co.kr", "hong_1@naver.com"])
def test_emails_are_masked(email):
    assert mask_contacts(f"이메일 {email}로 연락") == "이메일 (이메일)로 연락"


def test_contacts_run_together_are_masked():
    masked = mask_contacts("홍길동|010-1234-5678|a@example.com\n01012345678a@example.com")
    assert "1234" not in masked and "example" not in masked


@pytest.mark.parametrize(
    "text",
    [
        "2023.02 - 2024.03 응답 시간 1,200ms → 300ms (75% 단축)",
        "2024-01-10 ~ 2024-12-31, 2010 1234 5678",
        "매출 1,010,123,456원, 사용자 10,123,456명, 0.02 100 2000",
        "react@18.2.0, node@20, @Transactional, p99 0.010초",
        "주문번호 20240101012345678",
        "[E:0a010123-0507-4123-8123-a01012345678]",
    ],
)
def test_career_facts_are_kept(text):
    assert mask_contacts(text) == text


def test_evaluation_texts_are_unchanged():
    data = json.loads((Path(__file__).parents[2] / "evals/verification/dataset.json").read_text(encoding="utf-8"))
    for text in [s["text"] for s in data["sources"]] + [c["sentence"] for c in data["cases"]]:
        assert mask_contacts(text) == text


def test_longest_source_is_masked_quickly():
    start = time.perf_counter()
    for ch in ("a", "0", "a.", "010 "):
        mask_contacts((ch * 50_000)[:50_000])
    assert time.perf_counter() - start < 2
