"""Polar.sh SaaS abonelik router'ı (/api/v1/billing/*)."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from api.deps import require_roles, user_rate_limit
from core.config import settings
from core.database import get_db
from core.ratelimit import rate_limit
from models.role import RoleType
from models.tutor import Tutor
from schemas.billing import (
    BillingMeOut,
    BillingPlansOut,
    CheckoutCreateIn,
    CheckoutOut,
    CheckoutSyncIn,
    PortalOut,
    WebhookAckOut,
)
from services import billing_service

router = APIRouter(prefix="/billing", tags=["billing"])

_billing_write_limit = user_rate_limit(
    key="billing_write",
    limit=settings.RATE_LIMIT_PAYMENT,
    window_seconds=settings.RATE_LIMIT_WINDOW_SECONDS,
)

_plans_public_limit = rate_limit(
    key="billing_plans",
    limit=settings.RATE_LIMIT_TRACKING,
    window_seconds=settings.RATE_LIMIT_WINDOW_SECONDS,
)


@router.get(
    "/plans",
    response_model=BillingPlansOut,
    dependencies=[Depends(_plans_public_limit)],
)
async def list_billing_plans(db: AsyncSession = Depends(get_db)):
    """Public fiyatlandırma sayfası için güncel USD planları ve erişilebilirlik."""
    return await billing_service.get_plans(db)


@router.get("/me", response_model=BillingMeOut)
async def read_my_billing(
    tutor: Tutor = Depends(require_roles(RoleType.TUTOR)),
    db: AsyncSession = Depends(get_db),
):
    """Öğretmenin aktif abonelik durumu ve Pro yetkileri."""
    return await billing_service.get_billing_me(db, tutor.id)


@router.post(
    "/checkout",
    response_model=CheckoutOut,
    dependencies=[Depends(_billing_write_limit)],
)
async def start_checkout(
    payload: CheckoutCreateIn,
    request: Request,
    tutor: Tutor = Depends(require_roles(RoleType.TUTOR)),
    db: AsyncSession = Depends(get_db),
):
    """Polar checkout oturumu açar (Embedded Checkout veya tam sayfa yönlendirme)."""
    return await billing_service.create_checkout_session(
        db,
        tutor,
        interval=payload.interval,
        request_origin=request.headers.get("origin"),
    )


@router.post(
    "/checkout/sync",
    response_model=BillingMeOut,
    dependencies=[Depends(_billing_write_limit)],
)
async def sync_checkout(
    payload: CheckoutSyncIn,
    tutor: Tutor = Depends(require_roles(RoleType.TUTOR)),
    db: AsyncSession = Depends(get_db),
):
    """`/billing/success?checkout_id=...` dönüşünde anlık Polar doğrulaması."""
    return await billing_service.sync_checkout(
        db, tutor, checkout_id=payload.checkout_id
    )


@router.post(
    "/portal",
    response_model=PortalOut,
    dependencies=[Depends(_billing_write_limit)],
)
async def open_customer_portal(
    tutor: Tutor = Depends(require_roles(RoleType.TUTOR)),
    db: AsyncSession = Depends(get_db),
):
    """Kart güncelleme, fatura indirme ve iptal için Polar Customer Portal linki."""
    return await billing_service.create_portal_session(db, tutor)


@router.post(
    "/webhooks/polar",
    response_model=WebhookAckOut,
    include_in_schema=False,
)
async def polar_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    """Standard Webhooks imza doğrulamalı Polar webhook alıcısı (ham gövde)."""
    raw_body = await request.body()
    return await billing_service.handle_polar_webhook(
        db, raw_body=raw_body, headers=request.headers
    )
