"""Polar.sh SaaS abonelik testleri — imza, idempotency, out-of-order, yaşam döngüsü ve yetki."""
from __future__ import annotations

import base64
import datetime
import json
import time
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError

from core import flags, polar
from core.config import Settings, settings
from models.billing import BillingWebhookEvent, TutorSubscription
from models.tutor import TutorStatus
from schemas.tutor import ExternalLinks, TutorProfileUpdate
from services import billing_service, search_service, tutor_service


def _utc(days: float = 0.0, offset_seconds: float = 0.0) -> datetime.datetime:
    return datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(
        days=days, seconds=offset_seconds
    )


# ── 1. Standard Webhooks imza doğrulama ──────────────────────────────────────


def test_standard_webhook_polar_whs_valid():
    secret = "polar_whs_test_secret_123456"
    body = b'{"type":"subscription.active","data":{"id":"sub_1"}}'
    now = 1_750_000_000
    headers = polar.sign_standard_webhook(
        body, secret=secret, msg_id="msg_abc", timestamp=now
    )
    msg_id, ts = polar.verify_standard_webhook(body, headers, secret, now=now + 10)
    assert msg_id == "msg_abc"
    assert ts == now


def test_standard_webhook_whsec_base64_and_key_rotation():
    raw_key = b"super-secret-bytes-for-rotation"
    secret = "whsec_" + base64.b64encode(raw_key).decode("ascii")
    body = b'{"type":"subscription.updated","data":{}}'
    now = 1_750_000_000
    headers = polar.sign_standard_webhook(
        body, secret=secret, msg_id="msg_rot", timestamp=now
    )
    headers["webhook-signature"] = "v1,aW52YWxpZA== " + headers["webhook-signature"]
    msg_id, ts = polar.verify_standard_webhook(body, headers, secret, now=now)
    assert (msg_id, ts) == ("msg_rot", now)


def test_standard_webhook_rejects_tampered_body():
    secret = "polar_whs_tamper_test"
    body = b'{"type":"subscription.active"}'
    now = 1_750_000_000
    headers = polar.sign_standard_webhook(
        body, secret=secret, msg_id="msg_1", timestamp=now
    )
    with pytest.raises(polar.WebhookVerificationError):
        polar.verify_standard_webhook(
            b'{"type":"subscription.active","x":1}', headers, secret, now=now
        )


def test_standard_webhook_rejects_expired_and_future_timestamps():
    secret = "polar_whs_replay_test"
    body = b"{}"
    now = 1_750_000_000
    old_headers = polar.sign_standard_webhook(
        body, secret=secret, msg_id="msg_old", timestamp=now - 301
    )
    with pytest.raises(polar.WebhookVerificationError):
        polar.verify_standard_webhook(body, old_headers, secret, now=now)

    future_headers = polar.sign_standard_webhook(
        body, secret=secret, msg_id="msg_fut", timestamp=now + 301
    )
    with pytest.raises(polar.WebhookVerificationError):
        polar.verify_standard_webhook(body, future_headers, secret, now=now)


def test_standard_webhook_rejects_missing_headers():
    with pytest.raises(polar.WebhookVerificationError):
        polar.verify_standard_webhook(b"{}", {}, "polar_whs_x")


# ── 2. Merkezi aktif_pro_mu / is_subscription_pro kuralları ──────────────────


def _sub(**kw) -> TutorSubscription:
    defaults = dict(
        tutor_id=10,
        provider="polar",
        plan_tier="pro",
        billing_interval="monthly",
        status="active",
        current_period_end=_utc(days=15),
        cancel_at_period_end=False,
    )
    defaults.update(kw)
    return TutorSubscription(**defaults)


def test_is_subscription_pro_lifecycle_transitions():
    now = _utc()
    assert billing_service.is_subscription_pro(None, now=now) is False
    assert billing_service.is_subscription_pro(_sub(status="active"), now=now) is True
    assert billing_service.is_subscription_pro(_sub(status="trialing"), now=now) is True

    # subscription.canceled dönem sonuna kadar Pro bırakır
    canceled_future = _sub(
        status="canceled",
        cancel_at_period_end=True,
        current_period_end=_utc(days=5),
    )
    assert billing_service.is_subscription_pro(canceled_future, now=now) is True

    # Dönem bittiğinde (current_period_end <= now) otomatik düşer
    canceled_expired = _sub(
        status="canceled",
        cancel_at_period_end=True,
        current_period_end=_utc(offset_seconds=-1),
    )
    assert billing_service.is_subscription_pro(canceled_expired, now=now) is False

    # Webhook kaçsa bile süresi dolan active kayıt otomatik düşer
    active_expired = _sub(status="active", current_period_end=_utc(offset_seconds=-5))
    assert billing_service.is_subscription_pro(active_expired, now=now) is False

    # revoked / past_due / incomplete / free anında düşer
    assert billing_service.is_subscription_pro(_sub(status="revoked"), now=now) is False
    assert billing_service.is_subscription_pro(_sub(status="past_due"), now=now) is False
    assert billing_service.is_subscription_pro(_sub(status="incomplete"), now=now) is False
    assert billing_service.is_subscription_pro(_sub(plan_tier="free"), now=now) is False


def test_entitlements_v1_excludes_featured():
    pro_ent = billing_service.entitlements_for(True).model_dump()
    assert pro_ent == {
        "has_personal_page": True,
        "can_show_external_links": True,
        "has_pro_badge": True,
    }
    assert "is_featured" not in pro_ent


# ── 3. Config guard testleri ─────────────────────────────────────────────────


def _base_env() -> dict[str, object]:
    return dict(
        POSTGRES_USER="u",
        POSTGRES_PASSWORD="p",
        POSTGRES_DB="d",
        JWT_SECRET_KEY="x" * 40,
        ENVIRONMENT="development",
    )


def test_config_allows_empty_polar_in_dev():
    cfg = Settings(
        _env_file=None,
        **_base_env(),
        POLAR_ACCESS_TOKEN="",
        POLAR_WEBHOOK_SECRET="",
        POLAR_PRODUCT_ID_PRO_MONTHLY="",
        POLAR_PRODUCT_ID_PRO_YEARLY="",
    )
    assert cfg.POLAR_CONFIGURED is False
    assert cfg.POLAR_API_BASE_URL == "https://sandbox-api.polar.sh/v1"


def test_config_rejects_half_configured_polar():
    with pytest.raises(ValidationError, match="POLAR_WEBHOOK_SECRET"):
        Settings(
            _env_file=None,
            **_base_env(),
            POLAR_ACCESS_TOKEN="polar_oat_123",
            POLAR_WEBHOOK_SECRET="",
            POLAR_PRODUCT_ID_PRO_MONTHLY="prod_m",
        )


def test_config_rejects_sandbox_polar_in_production():
    with pytest.raises(ValidationError, match="POLAR_ENV='sandbox'"):
        Settings(
            _env_file=None,
            POSTGRES_USER="u",
            POSTGRES_PASSWORD="p",
            POSTGRES_DB="d",
            JWT_SECRET_KEY="x" * 40,
            ENVIRONMENT="production",
            PAYMENT_PROVIDER="iyzico",
            IYZICO_API_KEY="k",
            IYZICO_SECRET_KEY="s",
            EMAIL_PROVIDER="smtp",
            SMS_PROVIDER="netgsm",
            AUTO_CREATE_DB=False,
            SEED_DEMO_DATA=False,
            AWS_ACCESS_KEY_ID="r2key",
            AWS_SECRET_ACCESS_KEY="r2sec",
            AWS_ENDPOINT_URL="https://acct.r2.cloudflarestorage.com",
            S3_PUBLIC_BUCKET="pub",
            S3_PRIVATE_BUCKET="priv",
            S3_PUBLIC_BASE_URL="https://cdn.etudya.com",
            S3_MANAGE_BUCKETS=False,
            BACKEND_CORS_ORIGINS=["https://etudya.com"],
            TRUSTED_PROXY_IPS=["172.16.0.0/12"],
            FRONTEND_BASE_URL="https://etudya.com",
            BACKEND_BASE_URL="https://etudya.com",
            ROUTING_PROVIDER="vroom",
            VROOM_URL="http://vroom:3000",
            POLAR_ENV="sandbox",
            POLAR_ACCESS_TOKEN="polar_oat_live",
            POLAR_WEBHOOK_SECRET="polar_whs_live",
            POLAR_PRODUCT_ID_PRO_MONTHLY="prod_m",
        )


# ── 4. ExternalLinks şema doğrulaması ────────────────────────────────────────


def test_external_links_validation():
    links = ExternalLinks(
        website="https://teacher.example.com",
        whatsapp="+1 555-234-5678",
        instagram="https://instagram.com/teacher",
        youtube="   ",
    )
    cleaned = links.to_clean_dict()
    assert cleaned == {
        "website": "https://teacher.example.com",
        "whatsapp": "https://wa.me/15552345678",
        "instagram": "https://instagram.com/teacher",
    }

    with pytest.raises(ValidationError):
        ExternalLinks(website="javascript:alert(1)")

    with pytest.raises(ValidationError):
        ExternalLinks(website="http://insecure.example.com")


# ── 5. Sahte async DB ile checkout / portal / webhook / entitlement testleri ─


class _FakeNested:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False


class _FakeBillingDB:
    """PostgreSQL bağımlılığı olmadan billing_service akışlarını test eder."""

    def __init__(self, tutors: dict[int, SimpleNamespace] | None = None):
        self.tutors = tutors or {}
        self.subscriptions: dict[int, TutorSubscription] = {}
        self.webhook_events: dict[str, BillingWebhookEvent] = {}
        self.flag_rows: dict[str, bool] = {}
        self._pending: list[object] = []

    def begin_nested(self):
        return _FakeNested()

    def add(self, obj):
        self._pending.append(obj)

    async def flush(self):
        for obj in list(self._pending):
            if isinstance(obj, BillingWebhookEvent):
                if obj.event_id in self.webhook_events:
                    self._pending.remove(obj)
                    raise IntegrityError("duplicate", {}, Exception("uq_event_id"))
                self.webhook_events[obj.event_id] = obj
        self._pending.clear()

    async def commit(self):
        await self.flush()

    async def get(self, model, pk):
        if model.__name__ == "Tutor":
            return self.tutors.get(pk)
        return None

    async def execute(self, stmt):
        sql = str(stmt)
        # Feature flag okuma
        if "feature_flags" in sql:
            params = stmt.compile().params
            key = next(iter(params.values()), None)
            val = self.flag_rows.get(key)
            return SimpleNamespace(scalar_one_or_none=lambda: val)

        # UPSERT tutor_subscriptions
        if sql.lstrip().upper().startswith("INSERT INTO TUTOR_SUBSCRIPTIONS"):
            params = stmt.compile().params
            tid = params["tutor_id"]
            sub = self.subscriptions.get(tid)
            if sub is None:
                sub = TutorSubscription(tutor_id=tid)
                self.subscriptions[tid] = sub
            for col in (
                "provider",
                "provider_customer_id",
                "provider_subscription_id",
                "provider_product_id",
                "plan_tier",
                "billing_interval",
                "status",
                "current_period_end",
                "cancel_at_period_end",
                "provider_updated_at",
            ):
                if col in params:
                    setattr(sub, col, params[col])
            return SimpleNamespace()

        # SELECT tutor_subscriptions
        if "FROM tutor_subscriptions" in sql:
            params = stmt.compile().params
            sub = None
            for k, v in params.items():
                if "tutor_id" in k:
                    sub = self.subscriptions.get(v)
                elif "provider_subscription_id" in k:
                    sub = next(
                        (s for s in self.subscriptions.values() if s.provider_subscription_id == v),
                        None,
                    )
                elif "provider_customer_id" in k:
                    sub = next(
                        (s for s in self.subscriptions.values() if s.provider_customer_id == v),
                        None,
                    )
            if "SELECT tutor_subscriptions.tutor_id" in sql:
                val = sub.tutor_id if sub else None
                return SimpleNamespace(scalar_one_or_none=lambda: val)
            return SimpleNamespace(scalar_one_or_none=lambda: sub)

        return SimpleNamespace(scalar_one_or_none=lambda: None, all=lambda: [])


@pytest.fixture
def polar_configured(monkeypatch):
    flags.reset_cache()
    monkeypatch.setattr(settings, "POLAR_ACCESS_TOKEN", "polar_oat_test")
    monkeypatch.setattr(settings, "POLAR_WEBHOOK_SECRET", "polar_whs_test_secret")
    monkeypatch.setattr(settings, "POLAR_PRODUCT_ID_PRO_MONTHLY", "prod_monthly")
    monkeypatch.setattr(settings, "POLAR_PRODUCT_ID_PRO_YEARLY", "prod_yearly")
    monkeypatch.setattr(settings, "FRONTEND_BASE_URL", "https://etudya.com")
    yield
    flags.reset_cache()


@pytest.mark.asyncio
async def test_checkout_returns_503_when_polar_unconfigured(monkeypatch):
    flags.reset_cache()
    monkeypatch.setattr(settings, "POLAR_ACCESS_TOKEN", "")
    monkeypatch.setattr(settings, "POLAR_WEBHOOK_SECRET", "")
    db = _FakeBillingDB()
    tutor = SimpleNamespace(
        id=1, email="t@example.com", full_name="Ada Tutor", status=TutorStatus.APPROVED
    )
    with pytest.raises(HTTPException) as exc:
        await billing_service.create_checkout_session(db, tutor, interval="monthly")
    assert exc.value.status_code == 503


@pytest.mark.asyncio
async def test_checkout_returns_503_when_feature_flag_disabled(polar_configured):
    db = _FakeBillingDB()
    db.flag_rows[flags.FLAG_TUTOR_BILLING_LIVE] = False
    tutor = SimpleNamespace(
        id=1, email="t@example.com", full_name="Ada Tutor", status=TutorStatus.APPROVED
    )
    with pytest.raises(HTTPException) as exc:
        await billing_service.create_checkout_session(db, tutor, interval="monthly")
    assert exc.value.status_code == 503
    assert exc.value.detail["code"] == "BILLING_DISABLED"


@pytest.mark.asyncio
async def test_suspended_tutor_cannot_start_checkout(polar_configured):
    db = _FakeBillingDB()
    tutor = SimpleNamespace(
        id=2, email="s@example.com", full_name="Sus Tutor", status=TutorStatus.SUSPENDED
    )
    with pytest.raises(HTTPException) as exc:
        await billing_service.create_checkout_session(db, tutor, interval="monthly")
    assert exc.value.status_code == 403
    assert exc.value.detail["code"] == "TUTOR_SUSPENDED"


@pytest.mark.asyncio
async def test_checkout_creates_redirect_with_checkout_id_placeholder(polar_configured):
    db = _FakeBillingDB()
    tutor = SimpleNamespace(
        id=7, email="pro@example.com", full_name="Pro Tutor", status=TutorStatus.APPROVED
    )
    fake_client = SimpleNamespace(
        create_checkout=AsyncMock(
            return_value={
                "id": "chk_123",
                "url": "https://sandbox.polar.sh/checkout/chk_123",
            }
        )
    )
    out = await billing_service.create_checkout_session(
        db, tutor, interval="yearly", client=fake_client
    )
    assert out.checkout_url == "https://sandbox.polar.sh/checkout/chk_123"
    assert out.checkout_id == "chk_123"
    kwargs = fake_client.create_checkout.await_args.kwargs
    assert kwargs["product_id"] == "prod_yearly"
    assert kwargs["external_customer_id"] == "tutor:7"
    assert kwargs["metadata"] == {"tutor_id": "7", "interval": "yearly"}
    assert kwargs["success_url"] == "https://etudya.com/billing/success?checkout_id={CHECKOUT_ID}"


@pytest.mark.asyncio
async def test_webhook_idempotency_out_of_order_and_lifecycle(polar_configured):
    tutor = SimpleNamespace(id=42, deleted_at=None)
    db = _FakeBillingDB(tutors={42: tutor})
    secret = settings.POLAR_WEBHOOK_SECRET
    now_ts = int(time.time())
    t1 = _utc(offset_seconds=-120)
    t2 = _utc(offset_seconds=-60)
    t3 = _utc(offset_seconds=-10)
    period_end = _utc(days=30)

    def send(msg_id: str, payload: dict):
        raw = json.dumps(payload).encode("utf-8")
        headers = polar.sign_standard_webhook(
            raw, secret=secret, msg_id=msg_id, timestamp=now_ts
        )
        return billing_service.handle_polar_webhook(
            db, raw_body=raw, headers=headers, now=now_ts
        )

    # 1. subscription.active → Pro açılır
    ack1 = await send(
        "wh_1",
        {
            "type": "subscription.active",
            "data": {
                "id": "sub_42",
                "customer_id": "cus_42",
                "product_id": "prod_monthly",
                "status": "active",
                "current_period_end": period_end.isoformat(),
                "cancel_at_period_end": False,
                "modified_at": t2.isoformat(),
                "metadata": {"tutor_id": "42"},
            },
        },
    )
    assert ack1.status == "processed"
    assert await billing_service.aktif_pro_mu(db, 42) is True
    assert db.subscriptions[42].billing_interval == "monthly"

    # 2. Aynı webhook-id tekrar gelirse duplicate (idempotent)
    ack_dup = await send(
        "wh_1",
        {
            "type": "subscription.active",
            "data": {"id": "sub_42", "metadata": {"tutor_id": "42"}},
        },
    )
    assert ack_dup.status == "duplicate"

    # 3. Sıra dışı eski event (t1 < t2) güncel durumu EZMEZ
    ack_stale = await send(
        "wh_stale",
        {
            "type": "subscription.revoked",
            "data": {
                "id": "sub_42",
                "status": "revoked",
                "modified_at": t1.isoformat(),
                "metadata": {"tutor_id": "42"},
            },
        },
    )
    assert ack_stale.status == "ignored"
    assert await billing_service.aktif_pro_mu(db, 42) is True

    # 4. subscription.canceled → dönem sonuna kadar Pro devam eder
    ack_cancel = await send(
        "wh_cancel",
        {
            "type": "subscription.canceled",
            "data": {
                "id": "sub_42",
                "customer_id": "cus_42",
                "product_id": "prod_monthly",
                "status": "canceled",
                "cancel_at_period_end": True,
                "current_period_end": period_end.isoformat(),
                "modified_at": t3.isoformat(),
                "metadata": {"tutor_id": "42"},
            },
        },
    )
    assert ack_cancel.status == "processed"
    assert db.subscriptions[42].cancel_at_period_end is True
    assert await billing_service.aktif_pro_mu(db, 42) is True

    # 5. subscription.revoked → anında Free'ye düşer
    ack_revoke = await send(
        "wh_revoke",
        {
            "type": "subscription.revoked",
            "data": {
                "id": "sub_42",
                "customer_id": "cus_42",
                "product_id": "prod_monthly",
                "status": "revoked",
                "current_period_end": period_end.isoformat(),
                "modified_at": _utc().isoformat(),
                "metadata": {"tutor_id": "42"},
            },
        },
    )
    assert ack_revoke.status == "processed"
    assert db.subscriptions[42].plan_tier == "free"
    assert await billing_service.aktif_pro_mu(db, 42) is False


@pytest.mark.asyncio
async def test_checkout_sync_enforces_owner_and_activates_pro(polar_configured):
    tutor = SimpleNamespace(id=55, deleted_at=None)
    db = _FakeBillingDB(tutors={55: tutor})
    period_end = _utc(days=30)

    # Başkasının checkout_id'si → 403
    wrong_client = SimpleNamespace(
        get_checkout=AsyncMock(
            return_value={"id": "chk_other", "metadata": {"tutor_id": "999"}}
        )
    )
    with pytest.raises(HTTPException) as exc:
        await billing_service.sync_checkout(
            db, tutor, checkout_id="chk_other", client=wrong_client
        )
    assert exc.value.status_code == 403

    # Kendi checkout_id'si → anında Pro sync
    good_client = SimpleNamespace(
        get_checkout=AsyncMock(
            return_value={
                "id": "chk_ok",
                "status": "succeeded",
                "subscription_id": "sub_55",
                "metadata": {"tutor_id": "55"},
            }
        ),
        get_subscription=AsyncMock(
            return_value={
                "id": "sub_55",
                "customer_id": "cus_55",
                "product_id": "prod_monthly",
                "status": "active",
                "current_period_end": period_end.isoformat(),
                "modified_at": _utc().isoformat(),
                "metadata": {"tutor_id": "55"},
            }
        ),
    )
    me = await billing_service.sync_checkout(
        db, tutor, checkout_id="chk_ok", client=good_client
    )
    assert me.is_pro is True
    assert me.entitlements.can_show_external_links is True
    assert me.entitlements.has_pro_badge is True
    assert me.entitlements.has_personal_page is True

    # Polar yeni abonelik checkout'unda subscription_id=None döner;
    # customer_id üzerinden list_customer_subscriptions ile eşleşmeli.
    tutor2 = SimpleNamespace(id=56, deleted_at=None)
    db.tutors[56] = tutor2
    customer_lookup_client = SimpleNamespace(
        get_checkout=AsyncMock(
            return_value={
                "id": "chk_new_sub",
                "status": "succeeded",
                "subscription_id": None,
                "customer_id": "cus_56",
                "product_id": "prod_monthly",
                "metadata": {"tutor_id": "56"},
            }
        ),
        list_customer_subscriptions=AsyncMock(
            return_value=[
                {
                    "id": "sub_56",
                    "customer_id": "cus_56",
                    "product_id": "prod_monthly",
                    "status": "active",
                    "current_period_end": period_end.isoformat(),
                    "modified_at": _utc().isoformat(),
                    "metadata": {"tutor_id": "56"},
                }
            ]
        ),
    )
    me2 = await billing_service.sync_checkout(
        db, tutor2, checkout_id="chk_new_sub", client=customer_lookup_client
    )
    assert me2.is_pro is True
    assert me2.billing_interval == "monthly"


# ── 6. Backend Entitlement Enforcement (External Links + Public Profile) ─────


@pytest.mark.asyncio
async def test_free_tutor_cannot_save_external_links(monkeypatch):
    monkeypatch.setattr(billing_service, "aktif_pro_mu", AsyncMock(return_value=False))
    tutor = SimpleNamespace(id=10, status=TutorStatus.APPROVED, external_links=None)
    db = _FakeBillingDB()
    payload = TutorProfileUpdate(
        external_links=ExternalLinks(website="https://my-site.com")
    )
    with pytest.raises(HTTPException) as exc:
        await tutor_service.update_profile(db, tutor, payload)
    assert exc.value.status_code == 403
    assert exc.value.detail["code"] == "PRO_REQUIRED"
    assert tutor.external_links is None


@pytest.mark.asyncio
async def test_pro_tutor_can_save_external_links_and_public_profile_gates_by_pro(
    monkeypatch,
):
    monkeypatch.setattr(billing_service, "aktif_pro_mu", AsyncMock(return_value=True))
    monkeypatch.setattr(tutor_service, "attach_subjects", AsyncMock())
    monkeypatch.setattr(tutor_service, "attach_availability", AsyncMock())

    tutor = SimpleNamespace(
        id=11,
        display_name="Deniz",
        first_name="Deniz",
        avatar_url=None,
        headline="Math Coach",
        bio="Bio",
        lesson_info=None,
        intro_video_url=None,
        first_lesson_free=True,
        hourly_rate=None,
        teaching_mode=None,
        gender=None,
        birth_date=None,
        last_seen_at=None,
        created_at=_utc(days=-10),
        rating_count=0,
        rating_sum=0,
        location_text=None,
        location_lat=None,
        location_lng=None,
        district=None,
        status=TutorStatus.APPROVED,
        external_links=None,
    )
    db = _FakeBillingDB()
    await tutor_service.update_profile(
        db,
        tutor,
        TutorProfileUpdate(
            external_links=ExternalLinks(
                website="https://deniz.dev", whatsapp="+15551234567"
            )
        ),
    )
    assert tutor.external_links == {
        "website": "https://deniz.dev",
        "whatsapp": "https://wa.me/15551234567",
    }

    # Aktif Pro iken public profilde dış linkler ve Pro rozeti görünür
    pub_pro = search_service._to_search_out(
        tutor, 3.5, 10.0, is_pro=True, include_external_links=True
    )
    assert pub_pro.is_pro is True
    assert pub_pro.has_personal_page is True
    assert pub_pro.external_links is not None
    assert pub_pro.external_links.website == "https://deniz.dev"

    # Abonelik bittiğinde/revoked olduğunda public profilde otomatik düşer
    pub_free = search_service._to_search_out(
        tutor, 3.5, 10.0, is_pro=False, include_external_links=True
    )
    assert pub_free.is_pro is False
    assert pub_free.has_personal_page is False
    assert pub_free.external_links is None
