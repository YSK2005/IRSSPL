"""step2_admin_groups_permissions_and_pricing_versions

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
Create Date: 2026-12-15 00:05:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = "b2c3d4e5f6a7"
down_revision: Union[str, Sequence[str], None] = "a1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add responsibility groups, approval limits, task history, pricing versions, and invoice snapshots."""
    op.create_table(
        "admin_responsibility_groups",
        sa.Column("group_id", sa.Uuid(), nullable=False),
        sa.Column("group_code", sa.String(length=48), nullable=False),
        sa.Column("name", sa.String(length=160), nullable=False),
        sa.Column("description", sa.String(length=500), nullable=False, server_default=""),
        sa.Column("default_permissions", sa.JSON(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("group_id"),
    )
    op.create_index(
        "ix_admin_responsibility_groups_group_code",
        "admin_responsibility_groups",
        ["group_code"],
        unique=True,
    )

    op.create_table(
        "admin_group_assignments",
        sa.Column("assignment_id", sa.Uuid(), nullable=False),
        sa.Column("account_id", sa.Uuid(), nullable=False),
        sa.Column("group_id", sa.Uuid(), nullable=False),
        sa.Column("assigned_by", sa.Uuid(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["account_id"], ["account.account_id"]),
        sa.ForeignKeyConstraint(["group_id"], ["admin_responsibility_groups.group_id"]),
        sa.ForeignKeyConstraint(["assigned_by"], ["account.account_id"]),
        sa.PrimaryKeyConstraint("assignment_id"),
        sa.UniqueConstraint("account_id", "group_id", name="uq_admin_group_assignment"),
    )

    op.create_table(
        "approval_limits",
        sa.Column("limit_id", sa.Uuid(), nullable=False),
        sa.Column("account_id", sa.Uuid(), nullable=True),
        sa.Column("group_id", sa.Uuid(), nullable=True),
        sa.Column("domain", sa.String(length=48), nullable=False),
        sa.Column("max_amount_minor", sa.Integer(), nullable=True),
        sa.Column("max_percent", sa.Integer(), nullable=True),
        sa.Column("requires_superadmin_above", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("updated_by", sa.Uuid(), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["account_id"], ["account.account_id"]),
        sa.ForeignKeyConstraint(["group_id"], ["admin_responsibility_groups.group_id"]),
        sa.ForeignKeyConstraint(["updated_by"], ["account.account_id"]),
        sa.PrimaryKeyConstraint("limit_id"),
    )

    with op.batch_alter_table("admin_task", schema=None) as batch_op:
        batch_op.add_column(sa.Column("title", sa.String(length=200), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("description", sa.String(length=500), nullable=False, server_default=""))
        batch_op.add_column(sa.Column("responsibility_group_id", sa.Uuid(), nullable=True))
        batch_op.add_column(sa.Column("required_permission", sa.String(length=64), nullable=True))
        batch_op.add_column(sa.Column("priority", sa.String(length=24), nullable=False, server_default="NORMAL"))
        batch_op.add_column(sa.Column("due_date", sa.DateTime(timezone=True), nullable=True))
        batch_op.add_column(sa.Column("approval_required", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch_op.add_column(sa.Column("escalation_history", sa.JSON(), nullable=False, server_default="[]"))
        batch_op.add_column(sa.Column("activity_history", sa.JSON(), nullable=False, server_default="[]"))
        batch_op.add_column(sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True))
        batch_op.create_foreign_key(
            "fk_admin_task_group_id",
            "admin_responsibility_groups",
            ["responsibility_group_id"],
            ["group_id"],
        )

    op.create_table(
        "task_assignment_history",
        sa.Column("history_id", sa.Uuid(), nullable=False),
        sa.Column("task_id", sa.Uuid(), nullable=False),
        sa.Column("from_admin_id", sa.Uuid(), nullable=True),
        sa.Column("to_admin_id", sa.Uuid(), nullable=True),
        sa.Column("actor_account_id", sa.Uuid(), nullable=True),
        sa.Column("action", sa.String(length=32), nullable=False),
        sa.Column("reason", sa.String(length=500), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["task_id"], ["admin_task.task_id"]),
        sa.ForeignKeyConstraint(["from_admin_id"], ["account.account_id"]),
        sa.ForeignKeyConstraint(["to_admin_id"], ["account.account_id"]),
        sa.ForeignKeyConstraint(["actor_account_id"], ["account.account_id"]),
        sa.PrimaryKeyConstraint("history_id"),
    )

    with op.batch_alter_table("fee_plans", schema=None) as batch_op:
        batch_op.add_column(sa.Column("batch_id", sa.Uuid(), nullable=True))
        batch_op.add_column(sa.Column("category_code", sa.String(length=48), nullable=True))
        batch_op.add_column(sa.Column("tax_rate_bps", sa.Integer(), nullable=False, server_default="0"))
        batch_op.add_column(sa.Column("coach_commission_pct", sa.Integer(), nullable=False, server_default="0"))
        batch_op.add_column(sa.Column("status", sa.String(length=24), nullable=False, server_default="ACTIVE"))
        batch_op.add_column(sa.Column("version", sa.Integer(), nullable=False, server_default="1"))
        batch_op.create_foreign_key("fk_fee_plans_batch_id", "batches", ["batch_id"], ["batch_id"])

    op.create_table(
        "fee_plan_versions",
        sa.Column("version_id", sa.Uuid(), nullable=False),
        sa.Column("fee_plan_id", sa.Uuid(), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("amount_minor", sa.Integer(), nullable=False),
        sa.Column("tax_rate_bps", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("currency", sa.String(length=8), nullable=False, server_default="INR"),
        sa.Column("billing_cycle", sa.String(length=24), nullable=False, server_default="ANNUAL"),
        sa.Column("academy_id", sa.Uuid(), nullable=True),
        sa.Column("batch_id", sa.Uuid(), nullable=True),
        sa.Column("category_code", sa.String(length=48), nullable=True),
        sa.Column("effective_from", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("effective_to", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="ACTIVE"),
        sa.Column("change_reason", sa.String(length=255), nullable=False, server_default=""),
        sa.Column("approved_by_account_id", sa.Uuid(), nullable=True),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by_account_id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["fee_plan_id"], ["fee_plans.fee_plan_id"]),
        sa.ForeignKeyConstraint(["academy_id"], ["academies.academy_id"]),
        sa.ForeignKeyConstraint(["batch_id"], ["batches.batch_id"]),
        sa.ForeignKeyConstraint(["approved_by_account_id"], ["account.account_id"]),
        sa.ForeignKeyConstraint(["created_by_account_id"], ["account.account_id"]),
        sa.PrimaryKeyConstraint("version_id"),
    )
    op.create_index("ix_fee_plan_versions_fee_plan_id", "fee_plan_versions", ["fee_plan_id"], unique=False)

    with op.batch_alter_table("invoices", schema=None) as batch_op:
        batch_op.add_column(sa.Column("tax_minor", sa.Integer(), nullable=False, server_default="0"))
        batch_op.add_column(sa.Column("discount_minor", sa.Integer(), nullable=False, server_default="0"))
        batch_op.add_column(sa.Column("fee_plan_id", sa.Uuid(), nullable=True))
        batch_op.add_column(sa.Column("pricing_version", sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column("pricing_snapshot", sa.JSON(), nullable=False, server_default="{}"))
        batch_op.create_foreign_key("fk_invoices_fee_plan_id", "fee_plans", ["fee_plan_id"], ["fee_plan_id"])


def downgrade() -> None:
    """Rollback Step 2 schema additions."""
    with op.batch_alter_table("invoices", schema=None) as batch_op:
        batch_op.drop_constraint("fk_invoices_fee_plan_id", type_="foreignkey")
        batch_op.drop_column("pricing_snapshot")
        batch_op.drop_column("pricing_version")
        batch_op.drop_column("fee_plan_id")
        batch_op.drop_column("discount_minor")
        batch_op.drop_column("tax_minor")

    op.drop_index("ix_fee_plan_versions_fee_plan_id", table_name="fee_plan_versions")
    op.drop_table("fee_plan_versions")

    with op.batch_alter_table("fee_plans", schema=None) as batch_op:
        batch_op.drop_constraint("fk_fee_plans_batch_id", type_="foreignkey")
        batch_op.drop_column("version")
        batch_op.drop_column("status")
        batch_op.drop_column("coach_commission_pct")
        batch_op.drop_column("tax_rate_bps")
        batch_op.drop_column("category_code")
        batch_op.drop_column("batch_id")

    op.drop_table("task_assignment_history")

    with op.batch_alter_table("admin_task", schema=None) as batch_op:
        batch_op.drop_constraint("fk_admin_task_group_id", type_="foreignkey")
        batch_op.drop_column("completed_at")
        batch_op.drop_column("activity_history")
        batch_op.drop_column("escalation_history")
        batch_op.drop_column("approval_required")
        batch_op.drop_column("due_date")
        batch_op.drop_column("priority")
        batch_op.drop_column("required_permission")
        batch_op.drop_column("responsibility_group_id")
        batch_op.drop_column("description")
        batch_op.drop_column("title")

    op.drop_table("approval_limits")
    op.drop_table("admin_group_assignments")
    op.drop_index("ix_admin_responsibility_groups_group_code", table_name="admin_responsibility_groups")
    op.drop_table("admin_responsibility_groups")
