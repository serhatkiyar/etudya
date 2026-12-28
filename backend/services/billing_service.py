"""Polar.sh SaaS abonelik servisi — yetki doğruluk kaynağı, checkout, portal ve webhook.

Kritik kurallar:
  * Tek merkezi yetki kaynağı: `is_subscription_pro` / `aktif_pro_mu` /
    `aktif_pro_kosul`. `subscription.canceled` dönem sonuna kadar Pro bırakır;
    `subscription.revoked` veya `current_period_end <= now()` anında yetki düşer.
  * Webhook'lar Standard Webhooks ile doğrulanır, `billing_webhook_events` ile
    idempotent işlenir ve `provider_updated_at` ile sıra dışı (out-of-order)
    event'lerin güncel durumu ezmesi engellenir.
  * Mevcut iyzico/escrow ödeme ve `TutorPromotion` sistemlerine dokunmaz.
"""
from __future__ import annotations

import datetime
import json
import logging
from collections.abc import Iterable, Mapping
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import and_, func, or_, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core import flags, frontend_yollari, polar
from core.config import settings
from models.billing import BillingWebhookEvent, TutorSubscription
from models.tutor import Tutor, TutorStatus
from schemas.billing import (
    BillingEntitlementsOut,
    BillingInterval,
    BillingMeOut,
    BillingPlanOut,
    BillingPlansOut,
    CheckoutOut,
    PortalOut,
    WebhookAckOut,
)

logger = logging.getLogger("etudya.billing")

_PRO_TIERS = frozenset({"pro", "studio"})
_PRO_ELIGIBLE_STATUSES = frozenset({"active", "trialing", "canceled"})
_HANDLED_SUBSCRIPTION_EVENTS = frozenset(
    {
        "subscription.created",
        "subscription.active",
        "subscription.updated",
        "subscription.canceled",
        "subscription.uncanceled",
        "subscription.revoked",
        "subscription.past_due",
    }
)
_KNOWN_STATUSES = frozenset(
    {"active", "trialing", "past_due", "canceled", "revoked", "incomplete"}
)


def _utcnow() -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc)


def _parse_iso_datetime(value: Any) -> datetime.datetime | None:
    if not value or not isinstance(value, str):
        return None
    raw = value.strip()
    if not raw:
        return None
    if raw.endswith("Z"):
        raw = raw[:-1] + "+00:00"
    try:
        dt = datetime.datetime.fromisoformat(raw)
    except ValueError:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=datetime.timezone.utc)
    return dt.astimezone(datetime.timezone.utc)


def _parse_tutor_id_from_polar(data: Mapping[str, Any]) -> int | None:
    """Polar payload'ından tutor_id çıkarır (metadata veya external_customer_id)."""
    metadata = data.get("metadata")
    if isinstance(metadata, Mapping):
        raw_id = metadata.get("tutor_id")
        if raw_id is not None:
            try:
                return int(str(raw_id).strip())
            except ValueError:
                pass

    for candidate in (
        data.get("external_customer_id"),
        (data.get("customer") or {}).get("external_id")
        if isinstance(data.get("customer"), Mapping)
        else None,
    ):
        if isinstance(candidate, str) and candidate.startswith("tutor:"):
            try:
                return int(candidate.split(":", 1)[1].strip())
            except ValueError:
                pass
    return None


def _resolve_plan_and_interval(
    product_id: str | None,
    *,
    recurring_interval: str | None = None,
    fallback_interval: str | None = None,
) -> tuple[str, str | None]:
    """Polar product_id → (plan_tier, billing_interval)."""
    pid = (product_id or "").strip()
    monthly_id = settings.POLAR_PRODUCT_ID_PRO_MONTHLY.strip()
    yearly_id = settings.POLAR_PRODUCT_ID_PRO_YEARLY.strip()

    if pid and monthly_id and pid == monthly_id:
        return "pro", "monthly"
    if pid and yearly_id and pid == yearly_id:
        return "pro", "yearly"

    raw_int = (recurring_interval or fallback_interval or "").strip().lower()
    if raw_int in ("month", "monthly"):
        return "pro", "monthly"
    if raw_int in ("year", "yearly", "annual"):
        return "pro", "yearly"
    return "pro", None


# ── Merkezi Yetki Kaynağı ────────────────────────────────────────────────────


def is_subscription_pro(
    sub: TutorSubscription | None,
    *,
    now: datetime.datetime | None = None,
) -> bool:
    """Tek merkezi Pro yetki kuralı (Python tarafı).

    * `plan_tier` pro/studio olmalı.
    * `status` active, trialing veya canceled (dönem sonuna kadar) olmalı.
      `revoked`, `past_due`, `incomplete` anında False döner.
    * `current_period_end` doluysa `current_period_end > now` şarttır;
      `canceled` durumunda `current_period_end` mutlaka dolu ve gelecekte olmalı.
    """
    if sub is None:
        return False
    if sub.plan_tier not in _PRO_TIERS:
        return False
    if sub.status not in _PRO_ELIGIBLE_STATUSES:
        return False

    ref_now = _utcnow() if now is None else now
    period_end = sub.current_period_end
    if period_end is not None:
        if period_end.tzinfo is None:
            period_end = period_end.replace(tzinfo=datetime.timezone.utc)
        if period_end <= ref_now:
            return False
        return True

    # period_end yoksa yalnız active/trialing izinli (canceled asla süresiz kalmaz).
    return sub.status in ("active", "trialing")


def aktif_pro_kosul():
    """SQL düzeyinde tek doğruluk kaynağı — `is_subscription_pro` ile birebir."""
    return and_(
        TutorSubscription.plan_tier.in_(("pro", "studio")),
        TutorSubscription.status.in_(("active", "trialing", "canceled")),
        or_(
            TutorSubscription.current_period_end > func.now(),
            and_(
                TutorSubscription.current_period_end.is_(None),
                TutorSubscription.status.in_(("active", "trialing")),
            ),
        ),
    )


async def get_subscription(
    db: AsyncSession, tutor_id: int
) -> TutorSubscription | None:
    return (
        await db.execute(
            select(TutorSubscription).where(TutorSubscription.tutor_id == tutor_id)
        )
    ).scalar_one_or_none()


async def aktif_pro_mu(
    db: AsyncSession,
    tutor_id: int,
    *,
    now: datetime.datetime | None = None,
) -> bool:
    """Öğretmenin şu anda yürürlükte bir Pro aboneliği var mı?"""
    sub = await get_subscription(db, tutor_id)
    return is_subscription_pro(sub, now=now)


async def aktif_pro_tutor_ids(
    db: AsyncSession, tutor_ids: Iterable[int]
) -> set[int]:
    """Toplu kontrol (arama/vitrin listeleri için N+1'siz)."""
    ids = list(dict.fromkeys(tutor_ids))
    if not ids:
        return set()
    rows = await db.execute(
        select(TutorSubscription.tutor_id).where(
            TutorSubscription.tutor_id.in_(ids),
            aktif_pro_kosul(),
        )
    )
    return {int(r[0]) for r in rows.all()}


def entitlements_for(is_pro: bool) -> BillingEntitlementsOut:
    """Pro v1 yetkileri: kişisel sayfa, dış bağlantılar ve Pro rozeti."""
    return BillingEntitlementsOut(
        has_personal_page=is_pro,
        can_show_external_links=is_pro,
        has_pro_badge=is_pro,
    )


# ── Kapı (Feature Flag + Yapılandırma) ───────────────────────────────────────


async def is_billing_available(db: AsyncSession | None) -> bool:
    if not settings.POLAR_CONFIGURED:
        return False
    return await flags.is_enabled(db, flags.FLAG_TUTOR_BILLING_LIVE)


async def assert_billing_open(db: AsyncSession) -> None:
    """Abonelik checkout/portal kapısı. Kapalı veya yapılandırılmamışsa 503."""
    if not await flags.is_enabled(db, flags.FLAG_TUTOR_BILLING_LIVE):
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            {
                "code": "BILLING_DISABLED",
                "message": "Pro subscription billing is currently unavailable.",
            },
        )
    if not settings.POLAR_CONFIGURED:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            {
                "code": "BILLING_NOT_CONFIGURED",
                "message": "Billing provider is not configured in this environment.",
            },
        )


def _product_id_for_interval(interval: BillingInterval) -> str:
    if interval == "monthly":
        pid = settings.POLAR_PRODUCT_ID_PRO_MONTHLY.strip()
    else:
        pid = settings.POLAR_PRODUCT_ID_PRO_YEARLY.strip()
    if not pid:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            {
                "code": "PLAN_NOT_CONFIGURED",
                "message": f"The {interval} Pro plan is not configured.",
            },
        )
    return pid


# ── Okuma Uçları ─────────────────────────────────────────────────────────────


async def get_plans(db: AsyncSession) -> BillingPlansOut:
    available = await is_billing_available(db)
    return BillingPlansOut(
        currency="USD",
        billing_available=available,
        plans=[
            BillingPlanOut(
                interval="monthly",
                price_usd=settings.POLAR_PRO_MONTHLY_PRICE_USD,
                available=available and bool(settings.POLAR_PRODUCT_ID_PRO_MONTHLY.strip()),
            ),
            BillingPlanOut(
                interval="yearly",
                price_usd=settings.POLAR_PRO_YEARLY_PRICE_USD,
                available=available and bool(settings.POLAR_PRODUCT_ID_PRO_YEARLY.strip()),
            ),
        ],
    )


async def get_billing_me(
    db: AsyncSession,
    tutor_id: int,
    *,
    now: datetime.datetime | None = None,
) -> BillingMeOut:
    sub = await get_subscription(db, tutor_id)
    pro = is_subscription_pro(sub, now=now)
    available = await is_billing_available(db)

    if sub is None:
        return BillingMeOut(
            plan_tier="free",
            billing_interval=None,
            status="none",
            current_period_end=None,
            cancel_at_period_end=False,
            is_pro=False,
            billing_available=available,
            entitlements=entitlements_for(False),
        )

    effective_tier = sub.plan_tier if pro else "free"
    return BillingMeOut(
        plan_tier=effective_tier,  # type: ignore[arg-type]
        billing_interval=sub.billing_interval,  # type: ignore[arg-type]
        status=sub.status,
        current_period_end=sub.current_period_end,
        cancel_at_period_end=sub.cancel_at_period_end,
        is_pro=pro,
        billing_available=available,
        entitlements=entitlements_for(pro),
    )


# ── Checkout & Portal ────────────────────────────────────────────────────────


async def create_checkout_session(
    db: AsyncSession,
    tutor: Tutor,
    *,
    interval: BillingInterval,
    request_origin: str | None = None,
    client: polar.PolarClient | None = None,
) -> CheckoutOut:
    await assert_billing_open(db)

    if tutor.status == TutorStatus.SUSPENDED:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            {
                "code": "TUTOR_SUSPENDED",
                "message": "Suspended tutor accounts cannot start a Pro subscription.",
            },
        )

    existing = await get_subscription(db, tutor.id)
    if is_subscription_pro(existing) and existing and not existing.cancel_at_period_end:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            {
                "code": "ALREADY_SUBSCRIBED",
                "message": (
                    "You already have an active Pro subscription. "
                    "Use the Billing Portal to change or manage your plan."
                ),
            },
        )

    product_id = _product_id_for_interval(interval)
    frontend_origin = settings.FRONTEND_BASE_URL.rstrip("/")
    allowed_origins = {
        frontend_origin,
        *(o.rstrip("/") for o in settings.BACKEND_CORS_ORIGINS),
    }
    clean_req_origin = (request_origin or "").strip().rstrip("/")
    embed_origin = (
        clean_req_origin if clean_req_origin in allowed_origins else frontend_origin
    )
    success_url = (
        f"{embed_origin}"
        f"{frontend_yollari.BILLING_SUCCESS}?checkout_id={{CHECKOUT_ID}}"
    )
    return_url = f"{embed_origin}{frontend_yollari.PRICING}"
    polar_client = client or polar.get_polar_client()
    try:
        res = await polar_client.create_checkout(
            product_id=product_id,
            success_url=success_url,
            return_url=return_url,
            embed_origin=embed_origin,
            customer_email=tutor.email,
            customer_name=tutor.full_name,
            external_customer_id=f"tutor:{tutor.id}",
            metadata={"tutor_id": str(tutor.id), "interval": interval},
        )
    except polar.PolarError as exc:
        logger.error("Polar checkout creation failed for tutor=%s: %s", tutor.id, exc.detail)
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            {
                "code": "POLAR_CHECKOUT_FAILED",
                "message": "Could not initialize checkout session. Please try again.",
            },
        ) from exc

    checkout_url = res.get("url")
    if not isinstance(checkout_url, str) or not checkout_url.startswith("https://"):
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            {
                "code": "POLAR_INVALID_RESPONSE",
                "message": "Billing provider returned an invalid checkout URL.",
            },
        )
    return CheckoutOut(
        checkout_url=checkout_url,
        checkout_id=res.get("id"),
        client_secret=res.get("client_secret"),
        polar_api_base_url=settings.POLAR_API_BASE_URL,
    )


async def create_portal_session(
    db: AsyncSession,
    tutor: Tutor,
    *,
    client: polar.PolarClient | None = None,
) -> PortalOut:
    await assert_billing_open(db)

    sub = await get_subscription(db, tutor.id)
    if sub is None or not sub.provider_customer_id:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND,
            {
                "code": "NO_SUBSCRIPTION",
                "message": "No active billing profile found for your account.",
            },
        )

    return_url = (
        f"{settings.FRONTEND_BASE_URL.rstrip('/')}"
        f"{frontend_yollari.AYARLAR}?bolum=billing"
    )
    polar_client = client or polar.get_polar_client()
    try:
        res = await polar_client.create_customer_portal_session(
            customer_id=sub.provider_customer_id,
            return_url=return_url,
        )
    except polar.PolarError as exc:
        logger.error("Polar portal creation failed for tutor=%s: %s", tutor.id, exc.detail)
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            {
                "code": "POLAR_PORTAL_FAILED",
                "message": "Could not open the billing portal. Please try again.",
            },
        ) from exc

    portal_url = res.get("customer_portal_url")
    if not isinstance(portal_url, str) or not portal_url.startswith("https://"):
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            {
                "code": "POLAR_INVALID_RESPONSE",
                "message": "Billing provider returned an invalid portal URL.",
            },
        )
    return PortalOut(portal_url=portal_url)


# ── UPSERT & Out-of-order Koruması ───────────────────────────────────────────


async def upsert_subscription_from_polar(
    db: AsyncSession,
    *,
    tutor_id: int,
    event_type: str,
    data: Mapping[str, Any],
    fallback_event_ts: datetime.datetime | None = None,
) -> tuple[bool, str | None]:
    """Polar abonelik verisini `tutor_subscriptions` tablosuna atomik UPSERT eder.

    Dönüş: ``(applied, reason_if_skipped)``.
    `provider_updated_at` mevcut satırdan eskiyse yazma atlanır (out-of-order koruması).
    """
    event_ts = (
        _parse_iso_datetime(data.get("modified_at"))
        or _parse_iso_datetime(data.get("updated_at"))
        or _parse_iso_datetime(data.get("started_at"))
        or _parse_iso_datetime(data.get("created_at"))
        or fallback_event_ts
        or _utcnow()
    )

    existing = await get_subscription(db, tutor_id)
    if (
        existing is not None
        and existing.provider_updated_at is not None
        and event_ts < existing.provider_updated_at
    ):
        logger.info(
            "Ignoring stale Polar event %s for tutor=%s (%s < %s)",
            event_type,
            tutor_id,
            event_ts.isoformat(),
            existing.provider_updated_at.isoformat(),
        )
        return False, "stale_event"

    provider_sub_id = data.get("id")
    provider_customer_id = data.get("customer_id") or (
        (data.get("customer") or {}).get("id")
        if isinstance(data.get("customer"), Mapping)
        else None
    )
    provider_product_id = data.get("product_id") or (
        (data.get("product") or {}).get("id")
        if isinstance(data.get("product"), Mapping)
        else None
    )
    recurring_interval = data.get("recurring_interval")
    metadata = data.get("metadata") if isinstance(data.get("metadata"), Mapping) else {}
    fallback_interval = (
        str(metadata.get("interval")) if metadata.get("interval") else None
    )

    plan_tier, billing_interval = _resolve_plan_and_interval(
        provider_product_id,
        recurring_interval=recurring_interval,
        fallback_interval=fallback_interval,
    )

    raw_status = str(data.get("status") or "").strip().lower()
    cancel_at_period_end = bool(data.get("cancel_at_period_end", False))
    current_period_end = _parse_iso_datetime(data.get("current_period_end"))

    # Event türüne göre kanonik durum
    if event_type == "subscription.revoked" or raw_status == "revoked":
        mapped_status = "revoked"
        plan_tier = "free"
        cancel_at_period_end = False
    elif event_type == "subscription.canceled" or raw_status == "canceled":
        mapped_status = "canceled"
        cancel_at_period_end = True
    elif event_type == "subscription.past_due" or raw_status == "past_due":
        mapped_status = "past_due"
    elif event_type == "subscription.uncanceled":
        mapped_status = "active"
        cancel_at_period_end = False
    elif event_type == "subscription.active":
        mapped_status = "active"
    elif raw_status in _KNOWN_STATUSES:
        mapped_status = raw_status
    else:
        mapped_status = "active" if event_type == "subscription.created" else "incomplete"

    if mapped_status == "revoked":
        plan_tier = "free"

    now = _utcnow()
    values = {
        "tutor_id": tutor_id,
        "provider": "polar",
        "provider_customer_id": provider_customer_id
        or (existing.provider_customer_id if existing else None),
        "provider_subscription_id": provider_sub_id
        or (existing.provider_subscription_id if existing else None),
        "provider_product_id": provider_product_id
        or (existing.provider_product_id if existing else None),
        "plan_tier": plan_tier,
        "billing_interval": billing_interval
        or (existing.billing_interval if existing else None),
        "status": mapped_status,
        "current_period_end": current_period_end
        if current_period_end is not None
        else (existing.current_period_end if existing else None),
        "cancel_at_period_end": cancel_at_period_end,
        "provider_updated_at": event_ts,
        "updated_at": now,
    }

    stmt = pg_insert(TutorSubscription).values(**values)
    stmt = stmt.on_conflict_do_update(
        index_elements=[TutorSubscription.tutor_id],
        set_={
            "provider": stmt.excluded.provider,
            "provider_customer_id": stmt.excluded.provider_customer_id,
            "provider_subscription_id": stmt.excluded.provider_subscription_id,
            "provider_product_id": stmt.excluded.provider_product_id,
            "plan_tier": stmt.excluded.plan_tier,
            "billing_interval": stmt.excluded.billing_interval,
            "status": stmt.excluded.status,
            "current_period_end": stmt.excluded.current_period_end,
            "cancel_at_period_end": stmt.excluded.cancel_at_period_end,
            "provider_updated_at": stmt.excluded.provider_updated_at,
            "updated_at": stmt.excluded.updated_at,
        },
    )
    await db.execute(stmt)
    await db.flush()
    return True, None


# ── Checkout Sync (/billing/success?checkout_id=...) ─────────────────────────


async def sync_checkout(
    db: AsyncSession,
    tutor: Tutor,
    *,
    checkout_id: str,
    client: polar.PolarClient | None = None,
) -> BillingMeOut:
    """`/billing/success` dönüşünde Polar checkout_id ile anlık doğrulama/sync yapar.

    Webhook henüz ulaşmamışsa kullanıcıyı bekletmeden aboneliği kesinleştirir;
    sahiplik kontrolü (`tutor_id`) zorunludur (IDOR engeli).
    """
    await assert_billing_open(db)
    polar_client = client or polar.get_polar_client()
    try:
        checkout = await polar_client.get_checkout(checkout_id)
    except polar.PolarError as exc:
        logger.warning(
            "Polar checkout sync failed for tutor=%s checkout=%s: %s",
            tutor.id,
            checkout_id,
            exc.detail,
        )
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            {
                "code": "POLAR_SYNC_FAILED",
                "message": "Could not verify checkout session with billing provider.",
            },
        ) from exc

    owner_id = _parse_tutor_id_from_polar(checkout)
    if owner_id != tutor.id:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            {
                "code": "CHECKOUT_OWNER_MISMATCH",
                "message": "This checkout session does not belong to your account.",
            },
        )

    checkout_status = str(checkout.get("status") or "").strip().lower()
    if checkout_status in ("succeeded", "confirmed"):
        sub_obj = checkout.get("subscription")
        sub_id = checkout.get("subscription_id") or (
            sub_obj.get("id") if isinstance(sub_obj, Mapping) else None
        )
        sub_data: Mapping[str, Any] = {}
        if isinstance(sub_id, str) and sub_id:
            try:
                sub_data = await polar_client.get_subscription(sub_id)
            except polar.PolarError:
                sub_data = sub_obj if isinstance(sub_obj, Mapping) else {}
        elif isinstance(sub_obj, Mapping):
            sub_data = sub_obj
        else:
            # Yeni abonelik checkout'larında Polar `checkout.subscription_id`'yi
            # null bırakır; aktif aboneliği `customer_id` üzerinden çekeriz.
            customer_id = checkout.get("customer_id")
            if isinstance(customer_id, str) and customer_id:
                try:
                    subs = await polar_client.list_customer_subscriptions(
                        customer_id=customer_id, active_only=True
                    )
                except polar.PolarError:
                    subs = []
                product_id = checkout.get("product_id")
                matched = next(
                    (s for s in subs if product_id and s.get("product_id") == product_id),
                    subs[0] if subs else None,
                )
                if matched:
                    sub_data = matched

        if sub_data:
            await upsert_subscription_from_polar(
                db,
                tutor_id=tutor.id,
                event_type="subscription.active",
                data=sub_data,
            )
            await db.commit()

    return await get_billing_me(db, tutor.id)


# ── Webhook İşleyici ─────────────────────────────────────────────────────────


async def _resolve_webhook_tutor_id(
    db: AsyncSession, data: Mapping[str, Any]
) -> int | None:
    tutor_id = _parse_tutor_id_from_polar(data)
    if tutor_id is not None:
        return tutor_id

    provider_sub_id = data.get("id")
    if isinstance(provider_sub_id, str) and provider_sub_id:
        found = (
            await db.execute(
                select(TutorSubscription.tutor_id).where(
                    TutorSubscription.provider_subscription_id == provider_sub_id
                )
            )
        ).scalar_one_or_none()
        if found is not None:
            return int(found)

    provider_customer_id = data.get("customer_id") or (
        (data.get("customer") or {}).get("id")
        if isinstance(data.get("customer"), Mapping)
        else None
    )
    if isinstance(provider_customer_id, str) and provider_customer_id:
        found = (
            await db.execute(
                select(TutorSubscription.tutor_id).where(
                    TutorSubscription.provider_customer_id == provider_customer_id
                )
            )
        ).scalar_one_or_none()
        if found is not None:
            return int(found)
    return None


async def handle_polar_webhook(
    db: AsyncSession,
    *,
    raw_body: bytes,
    headers: Mapping[str, str],
    now: float | None = None,
) -> WebhookAckOut:
    """Polar Standard Webhooks alıcısı (imza + idempotency + out-of-order)."""
    if not settings.POLAR_WEBHOOK_SECRET.strip():
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            {"code": "WEBHOOK_NOT_CONFIGURED", "message": "Webhook secret not set."},
        )

    try:
        event_id, ts_int = polar.verify_standard_webhook(
            raw_body, headers, settings.POLAR_WEBHOOK_SECRET, now=now
        )
    except polar.WebhookVerificationError as exc:
        logger.warning("Polar webhook rejected: %s", exc)
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            {"code": "INVALID_WEBHOOK_SIGNATURE", "message": str(exc)},
        ) from exc

    try:
        payload = json.loads(raw_body.decode("utf-8"))
        if not isinstance(payload, dict):
            raise ValueError("Webhook body must be a JSON object")
    except Exception as exc:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            {"code": "INVALID_WEBHOOK_JSON", "message": "Malformed JSON payload."},
        ) from exc

    event_type = str(payload.get("type") or "unknown").strip()
    data = payload.get("data") if isinstance(payload.get("data"), Mapping) else {}

    # Idempotency kaydını atomik olarak claim et (çift teslimatta 200 duplicate).
    event_row = BillingWebhookEvent(
        provider="polar",
        event_id=event_id,
        event_type=event_type,
        status="processed",
        payload=payload,
        processed_at=_utcnow(),
    )
    try:
        async with db.begin_nested():
            db.add(event_row)
            await db.flush()
    except IntegrityError:
        return WebhookAckOut(status="duplicate", event_id=event_id)

    if not await flags.is_enabled(db, flags.FLAG_TUTOR_BILLING_LIVE):
        logger.error(
            "Billing feature flag kapalıyken Polar webhook alındı: event_id=%s type=%s",
            event_id,
            event_type,
        )

    if event_type not in _HANDLED_SUBSCRIPTION_EVENTS:
        event_row.status = "ignored"
        event_row.error_message = "unhandled_event_type"
        await db.commit()
        return WebhookAckOut(status="ignored", event_id=event_id)

    tutor_id = await _resolve_webhook_tutor_id(db, data)
    if tutor_id is None:
        event_row.status = "ignored"
        event_row.error_message = "missing_tutor_id"
        await db.commit()
        return WebhookAckOut(status="ignored", event_id=event_id)

    tutor = await db.get(Tutor, tutor_id)
    if tutor is None or tutor.deleted_at is not None:
        event_row.status = "ignored"
        event_row.error_message = "tutor_not_found"
        await db.commit()
        return WebhookAckOut(status="ignored", event_id=event_id)

    fallback_ts = datetime.datetime.fromtimestamp(ts_int, tz=datetime.timezone.utc)
    try:
        applied, reason = await upsert_subscription_from_polar(
            db,
            tutor_id=tutor_id,
            event_type=event_type,
            data=data,
            fallback_event_ts=fallback_ts,
        )
    except Exception as exc:
        logger.exception("Polar webhook processing failed: event_id=%s", event_id)
        event_row.status = "failed"
        event_row.error_message = str(exc)[:500]
        await db.commit()
        raise HTTPException(
            status.HTTP_500_INTERNAL_SERVER_ERROR,
            {"code": "WEBHOOK_PROCESSING_ERROR", "message": "Failed to process event."},
        ) from exc

    if not applied:
        event_row.status = "ignored"
        event_row.error_message = reason
        await db.commit()
        return WebhookAckOut(status="ignored", event_id=event_id)

    event_row.status = "processed"
    event_row.processed_at = _utcnow()
    await db.commit()
    return WebhookAckOut(status="processed", event_id=event_id)
