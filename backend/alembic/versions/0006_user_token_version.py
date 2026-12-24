"""add token_version to users

Revision ID: 0006_user_token_version
Revises: 0005_guest_access_and_intake
Create Date: 2026-12-23 05:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0006_user_token_version"
down_revision: Union[str, None] = "0005_guest_access_and_intake"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("token_version", sa.Integer(), server_default="1", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("users", "token_version")
