"""add submitted_at to consultations

Revision ID: 0003_add_submitted_at_to_consultations
Revises: 0002_create_consultations_table
Create Date: 2026-12-20 02:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0003_add_submitted_at"
down_revision: Union[str, None] = "0002_create_consultations_table"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add nullable submitted_at timestamp column to consultations."""
    op.add_column(
        "consultations",
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    """Remove submitted_at column from consultations."""
    op.drop_column("consultations", "submitted_at")
