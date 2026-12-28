"""Polar.sh SaaS abonelik Pydantic şemaları."""
from __future__ import annotations

import datetime
from typing import Literal

from pydantic import BaseModel, Field

BillingInterval = Literal["monthly", "yearly"]
PlanTier = Literal["free", "pro", "studio"]


class BillingEntitlementsOut(BaseModel):
    """Pro v1 yetkileri (öne çıkarma bilinçli olarak dahil değildir)."""

    has_personal_page: bool = False
    can_show_external_links: bool = False
    has_pro_badge: bool = False


class BillingMeOut(BaseModel):
    plan_tier: PlanTier = "free"
    billing_interval: BillingInterval | None = None
    status: str = "none"
    current_period_end: datetime.datetime | None = None
    cancel_at_period_end: bool = False
    is_pro: bool = False
    billing_available: bool = False
    entitlements: BillingEntitlementsOut


class BillingPlanOut(BaseModel):
    interval: BillingInterval
    price_usd: int
    available: bool


class BillingPlansOut(BaseModel):
    currency: str = "USD"
    billing_available: bool
    plans: list[BillingPlanOut]


class CheckoutCreateIn(BaseModel):
    interval: BillingInterval = "monthly"


class CheckoutOut(BaseModel):
    checkout_url: str
    checkout_id: str | None = None
    client_secret: str | None = None
    polar_api_base_url: str | None = None


class CheckoutSyncIn(BaseModel):
    checkout_id: str = Field(min_length=1, max_length=255)


class PortalOut(BaseModel):
    portal_url: str


class WebhookAckOut(BaseModel):
    status: Literal["processed", "duplicate", "ignored"]
    event_id: str
