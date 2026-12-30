"""Telefon (SMS OTP) doğrulama akışı — e-posta token akışının telefon karşılığı.

Numara kullanıcı satırında (``phone`` + ``phone_verified_at``) tutulur; OTP kodu
ayrı ``phone_otps`` tablosunda hash'li, süreli ve deneme-limitli durur. Kod yalnız
SMS ile gider (geliştirmede console log'una). SMS gönderimi best-effort'tur.

``require_phone_verified`` eylem-kapısıdır: rezervasyon/ödeme/mesaj gibi kritik
uçlarda admin hariç doğrulanmamış kullanıcıyı 403 ile durdurur.
"""
from __future__ import annotations

import datetime
import hashlib
import re
import secrets

from fastapi import HTTPException, status
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from core import firebase_auth, sms, whatsapp
from core.config import settings
from core.firebase_auth import FirebaseTokenError
from models.phone_otp import PhoneOtp
from models.role import ROLE_IDS, RoleType

# Doğrulama yalnız admin HARİCİ rollerde anlamlıdır.
_ADMIN_ROLE = ROLE_IDS[RoleType.ADMIN]
_E164_RE = re.compile(r"^\+[1-9]\d{6,14}$")


def normalize_phone(raw: str) -> str | None:
    """Türk cep numarasını E.164'e (``+905XXXXXXXXX``) çevirir; geçersizse ``None``.

    Kabul: ``05XXXXXXXXX``, ``5XXXXXXXXX``, ``905...``, ``+905...`` (boşluk/(-)/() serbest).
    Uluslararası ``+`` ile başlayan geçerli E.164 numaralar (örn. ``+49...``)
    Firebase Phone Auth açıkken kabul edilir.
    """
    if not raw:
        return None
    stripped = re.sub(r"[\s\-()]+", "", raw.strip())
    if stripped.startswith("+") and not stripped.startswith("+90"):
        if _E164_RE.match(stripped):
            return stripped
        return None
    digits = re.sub(r"\D", "", stripped)
    if digits.startswith("90"):
        digits = digits[2:]
    elif digits.startswith("0"):
        digits = digits[1:]
    # Kalan 10 hane olmalı ve cep (5 ile başlar).
    if len(digits) != 10 or not digits.startswith("5"):
        return None
    return "+90" + digits


def mask_phone(phone: str | None) -> str:
    """Görüntüleme için maskeler: ``+905XX***XX67``."""
    if not phone or len(phone) < 6:
        return phone or ""
    return phone[:5] + "***" + phone[-2:]


def _hash(raw: str) -> str:
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _supports_phone(user) -> bool:
    """Admin'in telefon kolonu yoktur; doğrulama yalnız diğer rollerde."""
    return user.role_id != _ADMIN_ROLE and hasattr(user, "phone_verified_at")


async def request_otp(
    db: AsyncSession, user, raw_phone: str, *, kanal: str | None = None
) -> tuple[str, str]:
    """Numarayı normalize edip kullanıcıya yazar, OTP üretir ve gönderir.

    Kanal: WhatsApp ayarlıysa ve kullanıcı açıkça "sms" istemediyse önce
    WhatsApp denenir; gönderilemezse SMS'e düşülür. Numara değişiyorsa önceki
    doğrulama düşer. Bekleyen kodlar geçersiz kılınır.
    (maskeli numara, fiilen kullanılan kanal: "whatsapp" | "sms") döner.
    """
    if not _supports_phone(user):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Bu hesap için telefon doğrulama gerekmez."
        )
    phone = normalize_phone(raw_phone)
    if phone is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Geçerli bir Türkiye cep numarası gir (ör. 0532 123 45 67).",
        )

    if user.phone == phone and getattr(user, "phone_verified_at", None) is not None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Bu telefon numarası zaten doğrulanmış.",
        )

    now = datetime.datetime.now(datetime.timezone.utc)
    # Numara değiştiyse doğrulamayı düşür; numarayı (yeniden) yaz.
    if user.phone != phone:
        user.phone = phone
        user.phone_verified_at = None
    # Bekleyen kodları geçersiz kıl — her an tek aktif kod.
    await db.execute(
        update(PhoneOtp)
        .where(
            PhoneOtp.role_id == user.role_id,
            PhoneOtp.user_id == user.id,
            PhoneOtp.used_at.is_(None),
        )
        .values(used_at=now)
    )
    if kanal != "sms" and settings.WHATSAPP_PROVIDER.strip().lower() != "off":
        code = f"{secrets.randbelow(1_000_000):06d}"
        db.add(
            PhoneOtp(
                role_id=user.role_id,
                user_id=user.id,
                phone=phone,
                code_hash=_hash(code),
                expires_at=now
                + datetime.timedelta(minutes=settings.PHONE_OTP_TTL_MINUTES),
            )
        )
        await db.flush()
        if await whatsapp.send_otp_whatsapp(to=phone, code=code):
            return mask_phone(phone), "whatsapp"
        # WhatsApp başarısız oldu: Firebase SMS seçiliyse sunucu OTP'sini kapatıp
        # istemciye Firebase akışını başlatması için dön.
        if settings.FIREBASE_PHONE_AUTH_ENABLED:
            await db.execute(
                update(PhoneOtp)
                .where(
                    PhoneOtp.role_id == user.role_id,
                    PhoneOtp.user_id == user.id,
                    PhoneOtp.used_at.is_(None),
                )
                .values(used_at=now)
            )
            await db.flush()
            return mask_phone(phone), "firebase_sms"
        await sms.send_otp_sms(to=phone, code=code)
        return mask_phone(phone), "sms"

    if settings.FIREBASE_PHONE_AUTH_ENABLED:
        await db.flush()
        return mask_phone(phone), "firebase_sms"

    code = f"{secrets.randbelow(1_000_000):06d}"
    db.add(
        PhoneOtp(
            role_id=user.role_id,
            user_id=user.id,
            phone=phone,
            code_hash=_hash(code),
            expires_at=now
            + datetime.timedelta(minutes=settings.PHONE_OTP_TTL_MINUTES),
        )
    )
    await db.flush()
    await sms.send_otp_sms(to=phone, code=code)
    return mask_phone(phone), "sms"


async def verify_otp(db: AsyncSession, user, code: str) -> None:
    """Girilen kodu en güncel aktif OTP'ye karşı doğrular; başarıda numarayı onaylar.

    Hatalı/dolmuş/limit aşımı → 400. Deneme sayacı her hatalı denemede artar.
    """
    if not _supports_phone(user):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Bu hesap için telefon doğrulama gerekmez."
        )
    now = datetime.datetime.now(datetime.timezone.utc)
    otp = (
        await db.execute(
            select(PhoneOtp)
            .where(
                PhoneOtp.role_id == user.role_id,
                PhoneOtp.user_id == user.id,
                PhoneOtp.used_at.is_(None),
            )
            .order_by(PhoneOtp.id.desc())
            .limit(1)
            # Satır kilidi: eşzamanlı tahminler sayacı aynı değerden okuyup
            # tek artışa indiremesin (paralel istekle limit aşılıyordu).
            .with_for_update()
        )
    ).scalar_one_or_none()

    if otp is None or otp.expires_at <= now:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Kodun süresi doldu ya da yok. Yeni kod iste.",
        )
    # Deneme sayacı ve kilit, hata fırlatılmadan ÖNCE commit edilir: `get_db`
    # istisnada rollback yapar; yalnız flush edilseydi sayaç hiç kalıcı olmaz,
    # deneme limiti etkisiz kalır ve 6 haneli kod sınırsız denenebilirdi
    # (teslimat OTP'si `delivery_service.verify_delivery` ile aynı desen).
    if otp.attempts >= settings.PHONE_OTP_MAX_ATTEMPTS:
        otp.used_at = now
        await db.commit()
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Çok fazla hatalı deneme. Yeni kod iste.",
        )
    if not secrets.compare_digest(_hash(code.strip()), otp.code_hash):
        otp.attempts += 1
        await db.commit()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Kod hatalı.")

    otp.used_at = now
    user.phone = otp.phone
    user.phone_verified_at = now
    await db.flush()


async def verify_firebase_phone(
    db: AsyncSession, user, id_token: str
) -> None:
    """Firebase Phone Auth ID Token'ını doğrulayıp kullanıcının telefonunu onaylar."""
    if not _supports_phone(user):
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "Bu hesap için telefon doğrulama gerekmez."
        )
    if not settings.FIREBASE_PROJECT_ID:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Firebase SMS doğrulaması bu ortamda yapılandırılmamış.",
        )

    try:
        raw_phone = await firebase_auth.verify_firebase_phone_token(id_token)
    except FirebaseTokenError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc

    verified_phone = normalize_phone(raw_phone)
    if verified_phone is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Doğrulanan telefon numarası geçersiz biçimde.",
        )

    now = datetime.datetime.now(datetime.timezone.utc)
    # Bekleyen sunucu-tarafı OTP'leri kapat.
    await db.execute(
        update(PhoneOtp)
        .where(
            PhoneOtp.role_id == user.role_id,
            PhoneOtp.user_id == user.id,
            PhoneOtp.used_at.is_(None),
        )
        .values(used_at=now)
    )
    user.phone = verified_phone
    user.phone_verified_at = now
    await db.flush()


def require_phone_verified(user) -> None:
    """Eylem-kapısı: doğrulanmamışsa 403. Admin'de no-op (kapı uygulanmaz)."""
    if user.role_id == _ADMIN_ROLE:
        return
    if getattr(user, "phone_verified_at", None) is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Bu işlemi yapmadan önce telefon numaranı doğrulaman gerekiyor.",
        )
