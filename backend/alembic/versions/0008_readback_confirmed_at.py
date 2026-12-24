"""Add readback_confirmed_at to consultations

Revision ID: 0008_readback_confirmed_at
Revises: 0007_clinical_intake
Create Date: 2026-12-23 12:00:00.000000
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0008_readback_confirmed_at"
down_revision: Union[str, None] = "0007_clinical_intake"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "consultations",
        sa.Column("readback_confirmed_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("consultations", "readback_confirmed_at")
