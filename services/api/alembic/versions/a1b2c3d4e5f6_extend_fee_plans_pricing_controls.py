"""extend_fee_plans_pricing_controls

Revision ID: a1b2c3d4e5f6
Revises: fe5a7148f8e7
Create Date: 2026-12-14 23:50:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "fe5a7148f8e7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add academy-specific pricing, effective dates, and notes to fee_plans."""
    with op.batch_alter_table("fee_plans", schema=None) as batch_op:
        batch_op.add_column(sa.Column("academy_id", sa.Uuid(), nullable=True))
        batch_op.add_column(
            sa.Column(
                "effective_from",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            )
        )
        batch_op.add_column(sa.Column("effective_to", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(
            sa.Column("notes", sa.String(length=255), nullable=False, server_default="")
        )
        batch_op.add_column(
            sa.Column(
                "updated_at",
                sa.DateTime(timezone=True),
                nullable=False,
                server_default=sa.func.now(),
            )
        )
        batch_op.create_foreign_key(
            "fk_fee_plans_academy_id", "academies", ["academy_id"], ["academy_id"]
        )


def downgrade() -> None:
    """Remove extended pricing control columns from fee_plans."""
    with op.batch_alter_table("fee_plans", schema=None) as batch_op:
        batch_op.drop_constraint("fk_fee_plans_academy_id", type_="foreignkey")
        batch_op.drop_column("updated_at")
        batch_op.drop_column("notes")
        batch_op.drop_column("effective_to")
        batch_op.drop_column("effective_from")
        batch_op.drop_column("academy_id")
