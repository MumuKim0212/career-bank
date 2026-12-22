"""cover letter character limit unit

Revision ID: 0002
Revises: 0001

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = '0002'
down_revision: str | Sequence[str] | None = '0001'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


# The default keeps existing rows and the former Next.js app working.
def upgrade() -> None:
    op.add_column('cover_letter', sa.Column('charLimitUnit', sa.Text(), server_default='with_spaces', nullable=False))


def downgrade() -> None:
    op.drop_column('cover_letter', 'charLimitUnit')
