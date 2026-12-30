"""Firebase Phone Auth ID Token (RS256 JWT) doğrulayıcısı.

Ağır `firebase-admin` SDK'sı yerine mevcut `pyjwt` + `cryptography` + `httpx`
ile Google'ın resmi X.509 sertifika uç noktasından (`securetoken@system...`)
imza, `iss`, `aud`, `exp`, `iat`, `sub` ve `auth_time` tazeliğini doğrular.
"""
from __future__ import annotations

import datetime
import logging
import re
import time
from typing import Any

import httpx
import jwt
from cryptography import x509

from core.config import settings

logger = logging.getLogger("etudya.firebase_auth")

GOOGLE_CERTS_URL = (
    "https://www.googleapis.com/robot/v1/metadata/x509/"
    "securetoken@system.gserviceaccount.com"
)

# Firebase telefon doğrulama token'ı en fazla 15 dakika önce üretilmiş olmalı
# (eski bir oturum token'ının tekrar kullanılmasını engeller).
MAX_AUTH_AGE_SECONDS = 15 * 60
_DEFAULT_CACHE_TTL = 300

_certs_cache: dict[str, str] = {}
_certs_expires_at: float = 0.0


class FirebaseTokenError(Exception):
    """Firebase ID token doğrulaması başarısız olduğunda fırlatılır."""


def clear_certs_cache() -> None:
    """Testlerde sertifika önbelleğini sıfırlamak için."""
    global _certs_cache, _certs_expires_at
    _certs_cache = {}
    _certs_expires_at = 0.0


def _parse_max_age(cache_control: str | None) -> int:
    if not cache_control:
        return _DEFAULT_CACHE_TTL
    m = re.search(r"max-age=(\d+)", cache_control, flags=re.IGNORECASE)
    if not m:
        return _DEFAULT_CACHE_TTL
    return max(60, min(int(m.group(1)), 86_400))


async def _fetch_google_certs(*, force_refresh: bool = False) -> dict[str, str]:
    global _certs_cache, _certs_expires_at
    now = time.monotonic()
    if not force_refresh and _certs_cache and now < _certs_expires_at:
        return _certs_cache

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(GOOGLE_CERTS_URL)
            resp.raise_for_status()
            data = resp.json()
    except Exception as exc:
        logger.warning("Firebase public cert fetch failed: %s", exc)
        if _certs_cache:
            return _certs_cache
        raise FirebaseTokenError(
            "Doğrulama servisine şu an ulaşılamıyor. Lütfen tekrar dene."
        ) from exc

    if not isinstance(data, dict) or not data:
        raise FirebaseTokenError("Geçersiz doğrulama sertifika yanıtı.")

    ttl = _parse_max_age(resp.headers.get("cache-control"))
    _certs_cache = {str(k): str(v) for k, v in data.items()}
    _certs_expires_at = now + ttl
    return _certs_cache


async def verify_firebase_phone_token(
    id_token: str,
    *,
    project_id: str | None = None,
    max_auth_age_seconds: int = MAX_AUTH_AGE_SECONDS,
) -> str:
    """Firebase Phone Auth ID Token'ını doğrular ve içindeki E.164 telefonu döner."""
    pid = (project_id or settings.FIREBASE_PROJECT_ID or "").strip()
    if not pid:
        raise FirebaseTokenError("Firebase telefon doğrulaması yapılandırılmamış.")

    token = (id_token or "").strip()
    if not token:
        raise FirebaseTokenError("Doğrulama anahtarı boş.")

    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise FirebaseTokenError("Geçersiz doğrulama anahtarı.") from exc

    if header.get("alg") != "RS256":
        raise FirebaseTokenError("Desteklenmeyen imza algoritması.")

    kid = header.get("kid")
    if not kid or not isinstance(kid, str):
        raise FirebaseTokenError("İmza anahtar kimliği eksik.")

    certs = await _fetch_google_certs()
    pem = certs.get(kid)
    if pem is None:
        # Google anahtar döndürmüş olabilir; bir kez tazele.
        certs = await _fetch_google_certs(force_refresh=True)
        pem = certs.get(kid)
    if pem is None:
        raise FirebaseTokenError("Doğrulama anahtarı tanınmadı.")

    try:
        cert = x509.load_pem_x509_certificate(pem.encode("utf-8"))
        public_key = cert.public_key()
        claims: dict[str, Any] = jwt.decode(
            token,
            key=public_key,
            algorithms=["RS256"],
            audience=pid,
            issuer=f"https://securetoken.google.com/{pid}",
            options={"require": ["exp", "iat", "sub", "auth_time"]},
            leeway=30,
        )
    except jwt.ExpiredSignatureError as exc:
        raise FirebaseTokenError(
            "Doğrulama oturumunun süresi doldu. Kodu tekrar iste."
        ) from exc
    except jwt.PyJWTError as exc:
        raise FirebaseTokenError("Telefon doğrulama anahtarı geçersiz.") from exc

    sub = claims.get("sub")
    if not isinstance(sub, str) or not sub.strip():
        raise FirebaseTokenError("Geçersiz kullanıcı kimliği.")

    auth_time = claims.get("auth_time")
    now_ts = int(datetime.datetime.now(datetime.timezone.utc).timestamp())
    if not isinstance(auth_time, (int, float)) or auth_time > now_ts + 60:
        raise FirebaseTokenError("Geçersiz doğrulama zamanı.")
    if now_ts - int(auth_time) > max_auth_age_seconds:
        raise FirebaseTokenError(
            "Doğrulama kodu çok eski. Lütfen yeni SMS kodu iste."
        )

    phone = claims.get("phone_number")
    if not isinstance(phone, str) or not phone.strip():
        raise FirebaseTokenError("Doğrulama anahtarında telefon numarası bulunamadı.")

    return phone.strip()
