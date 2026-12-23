"""settings the admin changes while the server runs

Revision ID: 0004
Revises: 0003

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = '0004'
down_revision: str | Sequence[str] | None = '0003'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table('app_setting',
    sa.Column('id', sa.Integer(), autoincrement=False, nullable=False),
    sa.Column('dailyLimit', sa.Integer(), server_default='10', nullable=False),
    sa.Column('aiEnabled', sa.Boolean(), server_default='true', nullable=False),
    sa.Column('notice', sa.Text(), server_default='', nullable=False),
    sa.Column('model', sa.Text(), nullable=True),
    sa.CheckConstraint('id = 1', name='app_setting_one_row'),
    sa.PrimaryKeyConstraint('id')
    )
    op.execute('insert into app_setting (id) values (1)')


def downgrade() -> None:
    op.drop_table('app_setting')
