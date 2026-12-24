"""guest access and consultation intake fields

Revision ID: 0005_guest_access_and_intake
Revises: 0004_create_patient_profiles
Create Date: 2026-12-23 04:15:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "0005_guest_access_and_intake"
down_revision: Union[str, None] = "0004_create_patient_profiles"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add guest fields to users and intake/reply fields + replied status to consultations."""
    # PostgreSQL ALTER TYPE ADD VALUE cannot run inside a transaction block in older setups,
    # using autocommit_block ensures compatibility.
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE consultation_status ADD VALUE IF NOT EXISTS 'replied'")

    op.alter_column("users", "email", existing_type=sa.String(length=255), nullable=True)
    op.alter_column("users", "password_hash", existing_type=sa.String(length=255), nullable=True)
    op.add_column(
        "users",
        sa.Column("is_guest", sa.Boolean(), server_default="false", nullable=False),
    )
    op.add_column(
        "users",
        sa.Column("guest_expires_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("access_code", sa.String(length=8), nullable=True),
    )
    op.create_index(op.f("ix_users_access_code"), "users", ["access_code"], unique=True)
    op.create_index(op.f("ix_users_guest_expires_at"), "users", ["guest_expires_at"], unique=False)

    op.add_column("consultations", sa.Column("access_code", sa.String(length=8), nullable=True))
    op.add_column("consultations", sa.Column("patient_language", sa.String(length=16), nullable=True))
    op.add_column("consultations", sa.Column("transcript_original", sa.Text(), nullable=True))
    op.add_column("consultations", sa.Column("transcript_edited", sa.Text(), nullable=True))
    op.add_column("consultations", sa.Column("translation_en", sa.Text(), nullable=True))
    op.add_column("consultations", sa.Column("translation_provider", sa.Text(), nullable=True))
    op.add_column(
        "consultations",
        sa.Column("symptoms", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "consultations",
        sa.Column("body_areas", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column("consultations", sa.Column("duration_text", sa.Text(), nullable=True))
    op.add_column("consultations", sa.Column("severity", sa.Integer(), nullable=True))
    op.add_column("consultations", sa.Column("allergies_text", sa.Text(), nullable=True))
    op.add_column("consultations", sa.Column("medicines_text", sa.Text(), nullable=True))
    op.add_column("consultations", sa.Column("helper_role", sa.String(length=16), nullable=True))
    op.add_column(
        "consultations",
        sa.Column("consent_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column("consultations", sa.Column("doctor_note", sa.Text(), nullable=True))
    op.add_column("consultations", sa.Column("doctor_reply_text", sa.Text(), nullable=True))
    op.add_column("consultations", sa.Column("doctor_reply_translated", sa.Text(), nullable=True))
    op.add_column("consultations", sa.Column("doctor_reply_lang", sa.String(length=16), nullable=True))
    op.add_column(
        "consultations",
        sa.Column("replied_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "consultations",
        sa.Column("claimed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index(
        op.f("ix_consultations_access_code"),
        "consultations",
        ["access_code"],
        unique=False,
    )


def downgrade() -> None:
    """Revert consultations and users guest columns."""
    op.drop_index(op.f("ix_consultations_access_code"), table_name="consultations")
    for col in (
        "claimed_at",
        "replied_at",
        "doctor_reply_lang",
        "doctor_reply_translated",
        "doctor_reply_text",
        "doctor_note",
        "consent_at",
        "helper_role",
        "medicines_text",
        "allergies_text",
        "severity",
        "duration_text",
        "body_areas",
        "symptoms",
        "translation_provider",
        "translation_en",
        "transcript_edited",
        "transcript_original",
        "patient_language",
        "access_code",
    ):
        op.drop_column("consultations", col)

    op.drop_index(op.f("ix_users_guest_expires_at"), table_name="users")
    op.drop_index(op.f("ix_users_access_code"), table_name="users")
    op.drop_column("users", "access_code")
    op.drop_column("users", "guest_expires_at")
    op.drop_column("users", "is_guest")
    op.alter_column("users", "password_hash", existing_type=sa.String(length=255), nullable=False)
    op.alter_column("users", "email", existing_type=sa.String(length=255), nullable=False)
