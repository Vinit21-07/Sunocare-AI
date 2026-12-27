"""Add multi-clinic tables (clinics, clinic_members, clinic_invites) and consultations.clinic_id.

Revision ID: 0017_multi_clinic_and_plans
Revises: 0016_security_audit_consent
Create Date: 2026-12-27
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0017_multi_clinic_and_plans"
down_revision: Union[str, None] = "0016_security_audit_consent"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "clinics",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("slug", sa.String(length=64), nullable=False, unique=True),
        sa.Column("plan", sa.String(length=32), server_default="free", nullable=False),
        sa.Column("monthly_case_limit", sa.Integer(), server_default="100", nullable=False),
        sa.Column(
            "allowed_languages",
            postgresql.JSONB(),
            server_default='["en-IN","hi-IN","mr-IN"]',
            nullable=False,
        ),
        sa.Column("payment_mode", sa.String(length=16), server_default="test_only", nullable=False),
        sa.Column("is_active", sa.Boolean(), server_default="true", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_clinics_slug", "clinics", ["slug"], unique=True)

    op.create_table(
        "clinic_members",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "clinic_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("clinics.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("role", sa.String(length=16), server_default="doctor", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("clinic_id", "user_id", name="uq_clinic_member_clinic_user"),
    )
    op.create_index("ix_clinic_members_clinic_id", "clinic_members", ["clinic_id"])
    op.create_index("ix_clinic_members_user_id", "clinic_members", ["user_id"])

    op.create_table(
        "clinic_invites",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column(
            "clinic_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("clinics.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("code", sa.String(length=32), nullable=False, unique=True),
        sa.Column("role", sa.String(length=16), server_default="doctor", nullable=False),
        sa.Column(
            "created_by",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_clinic_invites_clinic_id", "clinic_invites", ["clinic_id"])
    op.create_index("ix_clinic_invites_code", "clinic_invites", ["code"], unique=True)

    op.add_column(
        "consultations",
        sa.Column(
            "clinic_id",
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey("clinics.id", ondelete="SET NULL"),
            nullable=True,
        ),
    )
    op.create_index("ix_consultations_clinic_id", "consultations", ["clinic_id"])


def downgrade() -> None:
    op.drop_index("ix_consultations_clinic_id", table_name="consultations")
    op.drop_column("consultations", "clinic_id")
    op.drop_index("ix_clinic_invites_code", table_name="clinic_invites")
    op.drop_index("ix_clinic_invites_clinic_id", table_name="clinic_invites")
    op.drop_table("clinic_invites")
    op.drop_index("ix_clinic_members_user_id", table_name="clinic_members")
    op.drop_index("ix_clinic_members_clinic_id", table_name="clinic_members")
    op.drop_table("clinic_members")
    op.drop_index("ix_clinics_slug", table_name="clinics")
    op.drop_table("clinics")
