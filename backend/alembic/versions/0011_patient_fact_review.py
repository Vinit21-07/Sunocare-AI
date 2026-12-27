"""Add cited patient facts and confirmation/approval timestamps.

Revision ID: 0011_patient_fact_review
Revises: 0010_audio_segment_receipts
Create Date: 2026-12-26 00:00:00.000000
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0011_patient_fact_review"
down_revision: Union[str, None] = "0010_audio_segment_receipts"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("consultations", sa.Column("extracted_facts", postgresql.JSONB(astext_type=sa.Text()), nullable=True))
    op.add_column("consultations", sa.Column("patient_facts_confirmed_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("consultations", sa.Column("doctor_facts_approved_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("consultations", "doctor_facts_approved_at")
    op.drop_column("consultations", "patient_facts_confirmed_at")
    op.drop_column("consultations", "extracted_facts")
