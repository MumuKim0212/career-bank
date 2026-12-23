"""numeric claims keep the whole number

Revision ID: 0005
Revises: 0004

"""
import re
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op
from app.lib.numbers import extract_numbers

revision: str = '0005'
down_revision: str | Sequence[str] | None = '0004'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# How numbers were read before: "6개월" became the claim "6개", "3천만 원" became "3천".
_OLD = re.compile(
    r"\d[\d,]*(?:\.\d+)?\s*(?:%|퍼센트|배|명|건|개|만|억|천|원|초|ms|분|시간|일|주|개월|년|회|tps|qps|gb|mb|tb|kb|x)?",
    re.IGNORECASE | re.ASCII,
)


# A cut-off claim no longer matches its number, which would let an unconfirmed number through.
# An exact value typed for the cut-off form may lack the rest of the unit, so the user is asked again.
def upgrade() -> None:
    db = op.get_bind()
    rows = db.execute(sa.text(
        'select c.id, c.claim, to_jsonb(e) ->> c.field as text '
        'from numeric_claim c join experience e on e.id = c."experienceId"'
    )).all()
    copy = sa.text(
        'insert into numeric_claim (id, "experienceId", field, claim, status) '
        'select gen_random_uuid()::text, "experienceId", field, :number, '
        "case when status = 'exact_value' then 'unconfirmed' else status end "
        'from numeric_claim where id = :id on conflict do nothing'
    )
    for id, claim, text in rows:
        numbers = extract_numbers(text or '')
        whole = [n for n in numbers if n != claim and _OLD.match(n).group().strip() == claim]
        for number in whole:
            db.execute(copy, {'id': id, 'number': number})
        if whole and claim not in numbers:
            db.execute(sa.text('delete from numeric_claim where id = :id'), {'id': id})


# The former code reads the whole number too.
def downgrade() -> None:
    pass
