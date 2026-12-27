"""drop ai_call.estimated, which only marked calls made through a gateway

Revision ID: 0006
Revises: 0005

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = '0006'
down_revision: str | Sequence[str] | None = '0005'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_column('ai_call', 'estimated')


def downgrade() -> None:
    op.add_column('ai_call', sa.Column('estimated', sa.Boolean(), nullable=False, server_default=sa.false()))
