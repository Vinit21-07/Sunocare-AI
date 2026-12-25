"""Voice listen consent, session audio seconds, doctor attestation, speaking language

Revision ID: 0009_voice_reply_session
Revises: 0008_readback_confirmed_at
Create Date: 2026-12-23 18:40:00.000000
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0009_voice_reply_session"
down_revision: Union[str, None] = "0008_readback_confirmed_at"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("speaking_language", sa.String(length=16), nullable=True))

    op.add_column(
        "consultations",
        sa.Column("voice_listen_consent", sa.Boolean(), nullable=False, server_default="false"),
    )
    op.add_column(
        "consultations",
        sa.Column("audio_segment_seconds", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "consultations",
        sa.Column("doctor_reply_source_lang", sa.String(length=16), nullable=True),
    )
    op.add_column(
        "consultations",
        sa.Column("doctor_attested_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "consultations",
        sa.Column("patient_reply_seen_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("consultations", "patient_reply_seen_at")
    op.drop_column("consultations", "doctor_attested_at")
    op.drop_column("consultations", "doctor_reply_source_lang")
    op.drop_column("consultations", "audio_segment_seconds")
    op.drop_column("consultations", "voice_listen_consent")

    op.drop_column("users", "speaking_language")
