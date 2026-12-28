"""Polar.sh SaaS abonelik modelleri (tutor_subscriptions, billing_webhook_events).

Mevcut iyzico/escrow ödeme sisteminden tamamen bağımsızdır: öğretmenlere yönelik
SaaS çalışma alanı / araç aboneliğini (Pro plan) takip eder.
"""
from __future__ import annotations

import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from core.database import Base
from models.mixins import TimestampMixin

PLAN_TIERS: tuple[str, ...] = ("free", "pro", "studio")
BILLING_INTERVALS: tuple[str, ...] = ("monthly", "yearly")
SUBSCRIPTION_STATUSES: tuple[str, ...] = (
    "active",
    "trialing",
    "past_due",
    "canceled",
    "revoked",
    "incomplete",
)
WEBHOOK_EVENT_STATUSES: tuple[str, ...] = ("processed", "failed", "ignored")


class TutorSubscription(Base, TimestampMixin):
    """Öğretmenin güncel SaaS abonelik kaydı (tutor başına tek aktif satır, UPSERT).

    Yetki kararı (`aktif_pro_mu`) yalnızca `plan_tier` kolonuna değil,
    `status` + `current_period_end` bileşimine dayanır: webhook gecikse veya
    kaçsa bile süresi dolan abonelik otomatik olarak Free'ye düşer.
    """

    __tablename__ = "tutor_subscriptions"

    id: Mapped[int] = mapped_column(primary_key=True)
    tutor_id: Mapped[int] = mapped_column(
        ForeignKey("tutors.id", ondelete="CASCADE"), nullable=False
    )
    provider: Mapped[str] = mapped_column(
        String(30), nullable=False, server_default=text("'polar'")
    )
    provider_customer_id: Mapped[str | None] = mapped_column(
        String(255), nullable=True
    )
    provider_subscription_id: Mapped[str | None] = mapped_column(
        String(255), nullable=True
    )
    provider_product_id: Mapped[str | None] = mapped_column(
        String(255), nullable=True
    )

    plan_tier: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'free'")
    )
    billing_interval: Mapped[str | None] = mapped_column(
        String(20), nullable=True
    )
    status: Mapped[str] = mapped_column(
        String(30), nullable=False, server_default=text("'revoked'")
    )
    current_period_end: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    cancel_at_period_end: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    # Out-of-order webhook koruması: daha eski zaman damgalı event güncel
    # durumu ezmez.
    provider_updated_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    tutor: Mapped["Tutor"] = relationship()

    __table_args__ = (
        Index("uq_tutor_subscriptions_tutor_id", "tutor_id", unique=True),
        Index(
            "uq_tutor_subscriptions_provider_sub_id",
            "provider_subscription_id",
            unique=True,
            postgresql_where=text("provider_subscription_id IS NOT NULL"),
        ),
        Index(
            "ix_tutor_subscriptions_status_period_end",
            "status",
            "current_period_end",
        ),
        CheckConstraint(
            "plan_tier IN ('free', 'pro', 'studio')",
            name="ck_tutor_subscriptions_plan_tier",
        ),
        CheckConstraint(
            "billing_interval IS NULL OR billing_interval IN ('monthly', 'yearly')",
            name="ck_tutor_subscriptions_interval",
        ),
        CheckConstraint(
            "status IN ('active', 'trialing', 'past_due', 'canceled', 'revoked', 'incomplete')",
            name="ck_tutor_subscriptions_status",
        ),
    )


class BillingWebhookEvent(Base):
    """Idempotency ve denetim kaydı — aynı `event_id` (Standard Webhooks `webhook-id`)
    ikinci kez işlenmez."""

    __tablename__ = "billing_webhook_events"

    id: Mapped[int] = mapped_column(primary_key=True)
    provider: Mapped[str] = mapped_column(
        String(30), nullable=False, server_default=text("'polar'")
    )
    event_id: Mapped[str] = mapped_column(String(255), nullable=False)
    event_type: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, server_default=text("'processed'")
    )
    payload: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    received_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    processed_at: Mapped[datetime.datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    __table_args__ = (
        Index("uq_billing_webhook_events_event_id", "event_id", unique=True),
        Index("ix_billing_webhook_events_received_at", "received_at"),
        CheckConstraint(
            "status IN ('processed', 'failed', 'ignored')",
            name="ck_billing_webhook_events_status",
        ),
    )
