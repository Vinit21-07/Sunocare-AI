"""clinical intake_details, consultation_files, doctor_questions, and advice level

Revision ID: 0007_clinical_intake_files_questions
Revises: 0006_user_token_version
Create Date: 2026-12-23 05:30:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0007_clinical_intake"
down_revision: Union[str, None] = "0006_user_token_version"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("consultations", sa.Column("intake_details", postgresql.JSONB(), nullable=True))
    op.add_column("consultations", sa.Column("callback_phone", sa.String(length=20), nullable=True))
    op.add_column(
        "consultations",
        sa.Column("callback_consent", sa.Boolean(), server_default="false", nullable=False),
    )
    op.add_column("consultations", sa.Column("doctor_advice_level", sa.String(length=32), nullable=True))
    op.add_column("consultations", sa.Column("doctor_followup_text", sa.Text(), nullable=True))

    op.create_table(
        "consultation_files",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "consultation_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("consultations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("doc_date_text", sa.String(length=100), nullable=True),
        sa.Column("filename_safe", sa.String(length=120), nullable=False),
        sa.Column("mime", sa.String(length=64), nullable=False),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("data", sa.LargeBinary(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_consultation_files_consultation_id", "consultation_files", ["consultation_id"])

    op.create_table(
        "doctor_questions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "consultation_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("consultations.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "doctor_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("question_text", sa.Text(), nullable=False),
        sa.Column("answer_text", sa.Text(), nullable=True),
        sa.Column("asked_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("answered_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_doctor_questions_consultation_id", "doctor_questions", ["consultation_id"])


def downgrade() -> None:
    op.drop_index("ix_doctor_questions_consultation_id", table_name="doctor_questions")
    op.drop_table("doctor_questions")
    op.drop_index("ix_consultation_files_consultation_id", table_name="consultation_files")
    op.drop_table("consultation_files")
    op.drop_column("consultations", "doctor_followup_text")
    op.drop_column("consultations", "doctor_advice_level")
    op.drop_column("consultations", "callback_consent")
    op.drop_column("consultations", "callback_phone")
    op.drop_column("consultations", "intake_details")
