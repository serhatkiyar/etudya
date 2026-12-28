"""polar.sh saas abonelik tablolari ve egitmen dis baglantilari

Yeni tablolar:
  - tutor_subscriptions (tutor_id unique, provider_subscription_id partial unique,
    plan_tier / billing_interval / status check constraintleri, provider_updated_at)
  - billing_webhook_events (event_id unique idempotency tablosu)

Yeni kolon:
  - tutors.external_links (JSONB, nullable; Pro abonelik yetkisiyle korunur)

Revision ID: e2a4b6c8d0f1
Revises: d1f3a5b7c9e2
Create Date: 2026-12-28 20:45:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = "e2a4b6c8d0f1"
down_revision: Union[str, Sequence[str], None] = "d1f3a5b7c9e2"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "tutors",
        sa.Column(
            "external_links",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
    )

    op.create_table(
        "tutor_subscriptions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "tutor_id",
            sa.Integer(),
            sa.ForeignKey("tutors.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "provider",
            sa.String(length=30),
            nullable=False,
            server_default=sa.text("'polar'"),
        ),
        sa.Column("provider_customer_id", sa.String(length=255), nullable=True),
        sa.Column("provider_subscription_id", sa.String(length=255), nullable=True),
        sa.Column("provider_product_id", sa.String(length=255), nullable=True),
        sa.Column(
            "plan_tier",
            sa.String(length=20),
            nullable=False,
            server_default=sa.text("'free'"),
        ),
        sa.Column("billing_interval", sa.String(length=20), nullable=True),
        sa.Column(
            "status",
            sa.String(length=30),
            nullable=False,
            server_default=sa.text("'revoked'"),
        ),
        sa.Column("current_period_end", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "cancel_at_period_end",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("false"),
        ),
        sa.Column("provider_updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint(
            "plan_tier IN ('free', 'pro', 'studio')",
            name="ck_tutor_subscriptions_plan_tier",
        ),
        sa.CheckConstraint(
            "billing_interval IS NULL OR billing_interval IN ('monthly', 'yearly')",
            name="ck_tutor_subscriptions_interval",
        ),
        sa.CheckConstraint(
            "status IN ('active', 'trialing', 'past_due', 'canceled', 'revoked', 'incomplete')",
            name="ck_tutor_subscriptions_status",
        ),
    )
    op.create_index(
        "uq_tutor_subscriptions_tutor_id",
        "tutor_subscriptions",
        ["tutor_id"],
        unique=True,
    )
    op.create_index(
        "uq_tutor_subscriptions_provider_sub_id",
        "tutor_subscriptions",
        ["provider_subscription_id"],
        unique=True,
        postgresql_where=sa.text("provider_subscription_id IS NOT NULL"),
    )
    op.create_index(
        "ix_tutor_subscriptions_status_period_end",
        "tutor_subscriptions",
        ["status", "current_period_end"],
        unique=False,
    )

    op.create_table(
        "billing_webhook_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "provider",
            sa.String(length=30),
            nullable=False,
            server_default=sa.text("'polar'"),
        ),
        sa.Column("event_id", sa.String(length=255), nullable=False),
        sa.Column("event_type", sa.String(length=100), nullable=False),
        sa.Column(
            "status",
            sa.String(length=20),
            nullable=False,
            server_default=sa.text("'processed'"),
        ),
        sa.Column(
            "payload",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=True,
        ),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column(
            "received_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column("processed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "status IN ('processed', 'failed', 'ignored')",
            name="ck_billing_webhook_events_status",
        ),
    )
    op.create_index(
        "uq_billing_webhook_events_event_id",
        "billing_webhook_events",
        ["event_id"],
        unique=True,
    )
    op.create_index(
        "ix_billing_webhook_events_received_at",
        "billing_webhook_events",
        ["received_at"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_billing_webhook_events_received_at", table_name="billing_webhook_events")
    op.drop_index("uq_billing_webhook_events_event_id", table_name="billing_webhook_events")
    op.drop_table("billing_webhook_events")

    op.drop_index("ix_tutor_subscriptions_status_period_end", table_name="tutor_subscriptions")
    op.drop_index("uq_tutor_subscriptions_provider_sub_id", table_name="tutor_subscriptions")
    op.drop_index("uq_tutor_subscriptions_tutor_id", table_name="tutor_subscriptions")
    op.drop_table("tutor_subscriptions")

    op.drop_column("tutors", "external_links")
