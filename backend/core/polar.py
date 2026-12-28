"""Polar.sh REST API istemcisi (httpx) ve Standard Webhooks imza doğrulayıcısı.

Ağır üçüncü taraf SDK yerine projede zaten kurulu olan `httpx.AsyncClient`
kullanılır. Webhook doğrulaması Standard Webhooks (`webhook-id`,
`webhook-timestamp`, `webhook-signature`) standardını ve Polar'ın
`polar_whs_...` UTF-8 anahtar biçimini uygular.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import time
from collections.abc import Mapping
from typing import Any

import httpx

from core.config import settings

WEBHOOK_TOLERANCE_SECONDS = 300  # ±5 dakika replay koruması


class PolarError(Exception):
    """Polar API çağrılarında oluşan hata."""

    def __init__(self, detail: str, *, status_code: int | None = None) -> None:
        super().__init__(detail)
        self.detail = detail
        self.status_code = status_code


class WebhookVerificationError(Exception):
    """Standard Webhooks imza veya zaman damgası doğrulama hatası."""


def _candidate_key_bytes(secret: str) -> list[bytes]:
    """Polar SDK ile birebir uyumlu aday HMAC anahtarları.

    8 Eylül 2026 sonrası üretilen `whsec_...` sırları Standard Webhooks'a göre
    base64-decoded imzalanır; önceki/özel sırlar ham UTF-8 baytlarıyla imzalanır.
    İki biçimi de sırayla dener.
    """
    cleaned = secret.strip()
    candidates: list[bytes] = []
    if cleaned.startswith("whsec_"):
        try:
            candidates.append(base64.b64decode(cleaned[len("whsec_") :]))
        except Exception:
            pass
    utf8_bytes = cleaned.encode("utf-8")
    if utf8_bytes not in candidates:
        candidates.append(utf8_bytes)
    return candidates


def _secret_key_bytes(secret: str) -> bytes:
    """İmzalama (test) için birincil HMAC anahtar baytları."""
    return _candidate_key_bytes(secret)[0]


def sign_standard_webhook(
    raw_body: bytes,
    *,
    secret: str,
    msg_id: str,
    timestamp: int | None = None,
) -> dict[str, str]:
    """Testler ve yerel doğrulama için geçerli Standard Webhooks başlıkları üretir."""
    ts = int(time.time()) if timestamp is None else int(timestamp)
    signed_content = f"{msg_id}.{ts}.".encode("utf-8") + raw_body
    digest = hmac.new(
        _secret_key_bytes(secret), signed_content, hashlib.sha256
    ).digest()
    sig_b64 = base64.b64encode(digest).decode("ascii")
    return {
        "webhook-id": msg_id,
        "webhook-timestamp": str(ts),
        "webhook-signature": f"v1,{sig_b64}",
    }


def verify_standard_webhook(
    raw_body: bytes,
    headers: Mapping[str, str],
    secret: str,
    *,
    tolerance_seconds: int = WEBHOOK_TOLERANCE_SECONDS,
    now: float | None = None,
) -> tuple[str, int]:
    """Ham gövde ve Standard Webhooks başlıklarını doğrular.

    Başarılıysa ``(webhook_id, webhook_timestamp)`` döner; aksi hâlde
    ``WebhookVerificationError`` yükseltir.
    """
    if not secret or not secret.strip():
        raise WebhookVerificationError("Webhook secret is not configured")

    lowered = {k.lower(): v for k, v in headers.items()}
    msg_id = (lowered.get("webhook-id") or "").strip()
    ts_raw = (lowered.get("webhook-timestamp") or "").strip()
    sig_header = (lowered.get("webhook-signature") or "").strip()

    if not msg_id or not ts_raw or not sig_header:
        raise WebhookVerificationError("Missing Standard Webhooks headers")

    try:
        ts_int = int(ts_raw)
    except ValueError as exc:
        raise WebhookVerificationError("Invalid webhook-timestamp") from exc

    current_time = time.time() if now is None else now
    if abs(current_time - ts_int) > tolerance_seconds:
        raise WebhookVerificationError("Webhook timestamp outside tolerance window")

    key_candidates = _candidate_key_bytes(secret)
    if not key_candidates:
        raise WebhookVerificationError("Invalid webhook secret encoding")

    signed_content = f"{msg_id}.{ts_raw}.".encode("utf-8") + raw_body
    expected_digests = [
        hmac.new(kb, signed_content, hashlib.sha256).digest()
        for kb in key_candidates
    ]

    for token in sig_header.split():
        parts = token.split(",", 1)
        if len(parts) != 2 or parts[0] != "v1":
            continue
        try:
            provided = base64.b64decode(parts[1], validate=True)
        except Exception:
            continue
        if any(hmac.compare_digest(exp, provided) for exp in expected_digests):
            return msg_id, ts_int

    raise WebhookVerificationError("Invalid webhook signature")


class PolarClient:
    """Polar.sh API v1 için ince async HTTP istemcisi."""

    def __init__(
        self,
        *,
        access_token: str | None = None,
        base_url: str | None = None,
        timeout: float | None = None,
    ) -> None:
        self._token = (
            settings.POLAR_ACCESS_TOKEN if access_token is None else access_token
        )
        self._base_url = (
            settings.POLAR_API_BASE_URL if base_url is None else base_url
        ).rstrip("/")
        self._timeout = (
            settings.POLAR_HTTP_TIMEOUT_SECONDS if timeout is None else timeout
        )

    async def _request(
        self,
        method: str,
        path: str,
        *,
        json: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        if settings.POLAR_NETWORK_DISABLED:
            raise PolarError(
                "Polar outbound network is disabled (POLAR_NETWORK_DISABLED=True)",
                status_code=503,
            )
        if not self._token.strip():
            raise PolarError("POLAR_ACCESS_TOKEN is not configured", status_code=503)

        headers = {
            "Authorization": f"Bearer {self._token.strip()}",
            "Polar-Version": "2026-10",
            "Accept": "application/json",
            "Content-Type": "application/json",
        }
        try:
            async with httpx.AsyncClient(
                base_url=self._base_url,
                timeout=self._timeout,
                headers=headers,
            ) as client:
                resp = await client.request(method, path, json=json)
        except httpx.HTTPError as exc:
            raise PolarError(
                f"Polar request failed: {exc.__class__.__name__}", status_code=502
            ) from exc

        if resp.status_code >= 400:
            detail = resp.text[:300] if resp.text else f"HTTP {resp.status_code}"
            raise PolarError(
                f"Polar API error ({resp.status_code}): {detail}",
                status_code=resp.status_code,
            )

        data = resp.json()
        if not isinstance(data, dict):
            raise PolarError("Unexpected Polar API response format", status_code=502)
        return data

    async def create_checkout(
        self,
        *,
        product_id: str,
        success_url: str,
        return_url: str | None = None,
        embed_origin: str | None = None,
        customer_email: str,
        customer_name: str | None,
        external_customer_id: str,
        metadata: dict[str, str],
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "products": [product_id],
            "success_url": success_url,
            "customer_email": customer_email,
            "external_customer_id": external_customer_id,
            "metadata": metadata,
        }
        if return_url:
            payload["return_url"] = return_url
        if embed_origin:
            payload["embed_origin"] = embed_origin
        if customer_name:
            payload["customer_name"] = customer_name
        return await self._request("POST", "/checkouts/", json=payload)

    async def get_checkout(self, checkout_id: str) -> dict[str, Any]:
        return await self._request("GET", f"/checkouts/{checkout_id}")

    async def get_subscription(self, subscription_id: str) -> dict[str, Any]:
        return await self._request("GET", f"/subscriptions/{subscription_id}")

    async def list_customer_subscriptions(
        self,
        *,
        customer_id: str,
        active_only: bool = True,
    ) -> list[dict[str, Any]]:
        query = f"?customer_id={customer_id}&limit=10"
        if active_only:
            query += "&active=true"
        res = await self._request("GET", f"/subscriptions/{query}")
        items = res.get("items")
        return [it for it in items if isinstance(it, dict)] if isinstance(items, list) else []

    async def create_customer_portal_session(
        self,
        *,
        customer_id: str | None = None,
        external_customer_id: str | None = None,
        return_url: str | None = None,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {}
        if customer_id:
            payload["customer_id"] = customer_id
        elif external_customer_id:
            payload["external_customer_id"] = external_customer_id
        else:
            raise PolarError(
                "Either customer_id or external_customer_id is required",
                status_code=400,
            )
        if return_url:
            payload["return_url"] = return_url
        return await self._request("POST", "/customer-sessions/", json=payload)


def get_polar_client() -> PolarClient:
    return PolarClient()
