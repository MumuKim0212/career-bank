"""terms acceptance, AI calls, error history, visits

Revision ID: 0003
Revises: 0002

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = '0003'
down_revision: str | Sequence[str] | None = '0002'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _record_columns() -> list[sa.Column]:
    return [
        sa.Column('id', sa.Text(), primary_key=True),
        sa.Column('userId', sa.Text(), sa.ForeignKey('user.id', ondelete='CASCADE'), nullable=False),
        sa.Column('createdAt', sa.DateTime(), server_default=sa.text('now()'), nullable=False),
    ]


# New tables and a nullable column only, so the previous backend and the former Next.js app keep working.
def upgrade() -> None:
    op.add_column('user', sa.Column('termsAcceptedAt', sa.DateTime(), nullable=True))
    op.create_table('ai_call', *_record_columns(),
    sa.Column('step', sa.Text(), nullable=False),
    sa.Column('model', sa.Text(), nullable=False),
    sa.Column('inputTokens', sa.Integer(), nullable=True),
    sa.Column('outputTokens', sa.Integer(), nullable=True),
    sa.Column('ms', sa.Integer(), nullable=False),
    sa.Column('costUsd', sa.Double(), nullable=True),
    sa.Column('estimated', sa.Boolean(), nullable=False),
    sa.Column('error', sa.Text(), nullable=True),
    )
    op.create_table('error_log', *_record_columns(),
    sa.Column('kind', sa.Text(), nullable=False),
    sa.Column('targetId', sa.Text(), nullable=False),
    sa.Column('error', sa.Text(), nullable=False),
    )
    op.create_table('visit', *_record_columns(),
    sa.Column('path', sa.Text(), nullable=False),
    sa.Column('ip', sa.Text(), nullable=False),
    )


def downgrade() -> None:
    op.drop_table('visit')
    op.drop_table('error_log')
    op.drop_table('ai_call')
    op.drop_column('user', 'termsAcceptedAt')
