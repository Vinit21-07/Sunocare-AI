"""Persist STT segment receipts without storing audio bytes.

Revision ID: 0010_audio_segment_receipts
Revises: 0009_voice_reply_session
Create Date: 2026-12-23 22:30:00.000000
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0010_audio_segment_receipts"
down_revision: Union[str, None] = "0009_voice_reply_session"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "audio_segment_receipts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "consultation_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("consultations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("session_id", sa.String(length=64), nullable=False),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("duration_seconds", sa.Integer(), nullable=False),
        sa.Column("transcript", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("consultation_id", "session_id", "seq", name="uq_audio_segment_seq"),
    )
    op.create_index(
        "ix_audio_segment_receipts_consultation_id",
        "audio_segment_receipts",
        ["consultation_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_audio_segment_receipts_consultation_id", table_name="audio_segment_receipts")
    op.drop_table("audio_segment_receipts")