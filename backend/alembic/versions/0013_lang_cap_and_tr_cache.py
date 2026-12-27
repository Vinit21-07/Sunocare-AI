"""Add language_capabilities and translation_cache tables.

Revision ID: 0013_lang_cap_and_tr_cache
Revises: 0012_postgres_integrity_indexes
Create Date: 2026-12-27
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0013_lang_cap_and_tr_cache"
down_revision: Union[str, None] = "0012_postgres_integrity_indexes"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "language_capabilities",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("language_code", sa.String(length=16), nullable=False),
        sa.Column("task", sa.String(length=16), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("supported", sa.Boolean(), server_default="false", nullable=False),
        sa.Column("verification_status", sa.String(length=16), server_default="beta", nullable=False),
        sa.Column("model_or_service_id", sa.String(length=120), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint("language_code", "task", "provider", name="uq_lang_cap_lang_task_provider"),
    )
    op.create_index("ix_language_capabilities_language_code", "language_capabilities", ["language_code"])

    op.create_table(
        "translation_cache",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, nullable=False),
        sa.Column("cache_hash", sa.String(length=64), nullable=False, unique=True),
        sa.Column("source_language", sa.String(length=16), nullable=False),
        sa.Column("target_language", sa.String(length=16), nullable=False),
        sa.Column("model", sa.String(length=120), nullable=False),
        sa.Column("provider", sa.String(length=32), nullable=False),
        sa.Column("translated_text", sa.String(), nullable=False),
        sa.Column("warnings", postgresql.JSONB(), server_default="[]", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_translation_cache_cache_hash", "translation_cache", ["cache_hash"], unique=True)
    op.create_index("ix_translation_cache_expires_at", "translation_cache", ["expires_at"])


def downgrade() -> None:
    op.drop_index("ix_translation_cache_expires_at", table_name="translation_cache")
    op.drop_index("ix_translation_cache_cache_hash", table_name="translation_cache")
    op.drop_table("translation_cache")
    op.drop_index("ix_language_capabilities_language_code", table_name="language_capabilities")
    op.drop_table("language_capabilities")
