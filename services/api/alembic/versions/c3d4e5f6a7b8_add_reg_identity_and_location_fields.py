"""add_reg_identity_and_location_fields

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-12-15 00:40:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c3d4e5f6a7b8"
down_revision: Union[str, Sequence[str], None] = "b2c3d4e5f6a7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add identity_verification_status, location, skating, and consent fields to registration_applications."""
    with op.batch_alter_table("registration_applications", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column(
                "identity_verification_status",
                sa.String(length=24),
                nullable=False,
                server_default="SKIPPED",
            )
        )
        batch_op.add_column(sa.Column("city", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("district", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("state", sa.String(length=80), nullable=True))
        batch_op.add_column(sa.Column("previous_experience", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("previous_achievements", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("allergies", sa.Text(), nullable=True))
        batch_op.add_column(
            sa.Column("terms_accepted", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch_op.add_column(
            sa.Column("privacy_accepted", sa.Boolean(), nullable=False, server_default=sa.false())
        )
        batch_op.add_column(
            sa.Column(
                "code_of_conduct_accepted",
                sa.Boolean(),
                nullable=False,
                server_default=sa.false(),
            )
        )


def downgrade() -> None:
    """Remove extended registration columns."""
    with op.batch_alter_table("registration_applications", schema=None) as batch_op:
        batch_op.drop_column("code_of_conduct_accepted")
        batch_op.drop_column("privacy_accepted")
        batch_op.drop_column("terms_accepted")
        batch_op.drop_column("allergies")
        batch_op.drop_column("previous_achievements")
        batch_op.drop_column("previous_experience")
        batch_op.drop_column("state")
        batch_op.drop_column("district")
        batch_op.drop_column("city")
        batch_op.drop_column("identity_verification_status")
