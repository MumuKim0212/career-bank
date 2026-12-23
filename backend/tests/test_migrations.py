from alembic.config import Config
from sqlalchemy import select

from alembic import command
from app.models import Experience, NumericClaim, User


def test_claims_with_a_cut_off_unit_become_whole_numbers(db):
    user = User(email="a@example.com")
    db.add(user)
    db.flush()
    exp = Experience(user_id=user.id, title="t", role="6개월 인턴", results="서비스 2개를 2개월 만에, 매출 3천만 원, 30% 감소")
    db.add(exp)
    db.flush()
    old = [
        ("role", "6개", "correct", None), ("results", "2개", "unknown", None),
        ("results", "3천", "exact_value", "2천"), ("results", "30%", "exact_value", "28%"),
    ]  # fmt: skip
    db.add_all(NumericClaim(experience_id=exp.id, field=f, claim=c, status=s, exact_value=v) for f, c, s, v in old)
    db.commit()

    command.downgrade(Config("alembic.ini"), "0004")
    command.upgrade(Config("alembic.ini"), "head")
    rows = db.execute(select(NumericClaim.claim, NumericClaim.status, NumericClaim.exact_value)).all()
    assert sorted(rows) == [
        ("2개", "unknown", None), ("2개월", "unknown", None),
        ("30%", "exact_value", "28%"), ("3천만 원", "unconfirmed", None), ("6개월", "correct", None),
    ]  # fmt: skip
