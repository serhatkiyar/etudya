"""Firebase Phone Auth (RS256 ID Token + /auth/phone/config + /auth/me/phone/verify-firebase) testleri."""
from __future__ import annotations

import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock

import jwt
import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID

from core import firebase_auth
from core.config import Settings, settings


def _make_rsa_cert_and_key():
    """Testler için geçici RSA anahtar çifti ve self-signed X.509 PEM sertifika üretir."""
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    subject = issuer = x509.Name(
        [x509.NameAttribute(NameOID.COMMON_NAME, "securetoken.google.com")]
    )
    now = datetime.datetime.now(datetime.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(subject)
        .issuer_name(issuer)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(minutes=5))
        .not_valid_after(now + datetime.timedelta(days=1))
        .sign(key, hashes.SHA256())
    )
    cert_pem = cert.public_bytes(serialization.Encoding.PEM).decode("utf-8")
    return key, cert_pem


def _sign_firebase_token(
    key,
    *,
    kid: str = "test-kid-1",
    project_id: str = "etudya-test",
    phone_number: str | None = "+905321234567",
    auth_time_offset_seconds: int = -10,
    exp_offset_seconds: int = 3600,
    iss: str | None = None,
    aud: str | None = None,
    sub: str = "firebase-uid-123",
) -> str:
    now = int(datetime.datetime.now(datetime.timezone.utc).timestamp())
    payload: dict = {
        "iss": iss or f"https://securetoken.google.com/{project_id}",
        "aud": aud or project_id,
        "sub": sub,
        "iat": now - 15,
        "auth_time": now + auth_time_offset_seconds,
        "exp": now + exp_offset_seconds,
    }
    if phone_number is not None:
        payload["phone_number"] = phone_number
    return jwt.encode(payload, key, algorithm="RS256", headers={"kid": kid})


def test_config_rejects_partial_firebase_settings():
    with pytest.raises(ValueError, match="SMS_PROVIDER='firebase'"):
        Settings(
            SMS_PROVIDER="firebase",
            FIREBASE_PROJECT_ID="etudya-test",
            FIREBASE_WEB_API_KEY=None,
            FIREBASE_AUTH_DOMAIN=None,
        )

    cfg = Settings(
        SMS_PROVIDER="firebase",
        FIREBASE_PROJECT_ID="etudya-test",
        FIREBASE_WEB_API_KEY="AIzaSyTestKey123",
        FIREBASE_AUTH_DOMAIN="etudya-test.firebaseapp.com",
    )
    assert cfg.FIREBASE_PHONE_AUTH_ENABLED is True


@pytest.mark.asyncio
async def test_verify_firebase_phone_token_success(monkeypatch):
    key, cert_pem = _make_rsa_cert_and_key()
    token = _sign_firebase_token(key, phone_number="+905321234567")

    monkeypatch.setattr(
        firebase_auth,
        "_fetch_google_certs",
        AsyncMock(return_value={"test-kid-1": cert_pem}),
    )

    phone = await firebase_auth.verify_firebase_phone_token(
        token, project_id="etudya-test"
    )
    assert phone == "+905321234567"


@pytest.mark.asyncio
async def test_verify_firebase_phone_token_rejects_stale_auth_time(monkeypatch):
    key, cert_pem = _make_rsa_cert_and_key()
    token = _sign_firebase_token(
        key,
        phone_number="+905321234567",
        auth_time_offset_seconds=-3600,  # 1 saat önce -> reddedilmeli
    )
    monkeypatch.setattr(
        firebase_auth,
        "_fetch_google_certs",
        AsyncMock(return_value={"test-kid-1": cert_pem}),
    )

    with pytest.raises(firebase_auth.FirebaseTokenError, match="çok eski"):
        await firebase_auth.verify_firebase_phone_token(
            token, project_id="etudya-test"
        )


@pytest.mark.asyncio
async def test_verify_firebase_phone_token_rejects_wrong_audience(monkeypatch):
    key, cert_pem = _make_rsa_cert_and_key()
    token = _sign_firebase_token(key, aud="other-project")
    monkeypatch.setattr(
        firebase_auth,
        "_fetch_google_certs",
        AsyncMock(return_value={"test-kid-1": cert_pem}),
    )

    with pytest.raises(firebase_auth.FirebaseTokenError):
        await firebase_auth.verify_firebase_phone_token(
            token, project_id="etudya-test"
        )


@pytest.mark.asyncio
async def test_verify_firebase_phone_token_rejects_missing_phone(monkeypatch):
    key, cert_pem = _make_rsa_cert_and_key()
    token = _sign_firebase_token(key, phone_number=None)
    monkeypatch.setattr(
        firebase_auth,
        "_fetch_google_certs",
        AsyncMock(return_value={"test-kid-1": cert_pem}),
    )

    with pytest.raises(firebase_auth.FirebaseTokenError, match="telefon numarası"):
        await firebase_auth.verify_firebase_phone_token(
            token, project_id="etudya-test"
        )


@pytest.mark.asyncio
async def test_phone_config_endpoint_and_firebase_channel(monkeypatch):
    from api.routers.auth import get_phone_config
    from services import phone_service

    monkeypatch.setattr(settings, "SMS_PROVIDER", "firebase")
    monkeypatch.setattr(settings, "FIREBASE_PROJECT_ID", "etudya-test")
    monkeypatch.setattr(settings, "FIREBASE_WEB_API_KEY", "AIzaSyTestKey123")
    monkeypatch.setattr(
        settings, "FIREBASE_AUTH_DOMAIN", "etudya-test.firebaseapp.com"
    )
    monkeypatch.setattr(settings, "WHATSAPP_PROVIDER", "off")

    cfg = await get_phone_config()
    assert cfg.sms_provider == "firebase"
    assert cfg.whatsapp_enabled is False
    assert cfg.firebase is not None
    assert cfg.firebase.project_id == "etudya-test"
    assert cfg.firebase.api_key == "AIzaSyTestKey123"
    assert cfg.firebase.auth_domain == "etudya-test.firebaseapp.com"

    fake_db = SimpleNamespace(
        execute=AsyncMock(),
        add=lambda *_a, **_kw: None,
        flush=AsyncMock(),
    )
    fake_user = SimpleNamespace(
        id=42, role_id=2, phone=None, phone_verified_at=None
    )

    masked, kanal = await phone_service.request_otp(
        fake_db, fake_user, "0532 123 45 67", kanal="sms"
    )
    assert kanal == "firebase_sms"
    assert masked == "+9053***67"
    assert fake_user.phone == "+905321234567"
    assert fake_user.phone_verified_at is None

    # Firebase ID Token doğrulama kullanıcıyı onaylar
    key, cert_pem = _make_rsa_cert_and_key()
    fb_token = _sign_firebase_token(key, phone_number="+905321234567")
    monkeypatch.setattr(
        firebase_auth,
        "_fetch_google_certs",
        AsyncMock(return_value={"test-kid-1": cert_pem}),
    )

    await phone_service.verify_firebase_phone(fake_db, fake_user, fb_token)
    assert fake_user.phone == "+905321234567"
    assert fake_user.phone_verified_at is not None

    # Zaten doğrulanmış aynı numaraya tekrar OTP gönderilememeli
    from fastapi import HTTPException

    with pytest.raises(HTTPException) as exc_info:
        await phone_service.request_otp(
            fake_db, fake_user, "0532 123 45 67", kanal="sms"
        )
    assert exc_info.value.status_code == 400
    assert "zaten doğrulanmış" in str(exc_info.value.detail)
