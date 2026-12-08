from datetime import datetime, timedelta, timezone
import base64
import hashlib
import hmac
import secrets
from typing import Any

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
import jwt
import pyotp

from app.core.config import get_settings

_ph = PasswordHasher()


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return _ph.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def generate_opaque_token(nbytes: int = 32) -> str:
    return secrets.token_urlsafe(nbytes)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_access_token(
    subject_account_id: str,
    user_code: str,
    role_code: str,
    session_id: str,
    mfa_verified: bool,
    expires_minutes: int = 60,
) -> str:
    settings = get_settings()
    now = utcnow()
    payload: dict[str, Any] = {
        "sub": subject_account_id,
        "user_code": user_code,
        "role": role_code,
        "sid": session_id,
        "mfa": mfa_verified,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=expires_minutes)).timestamp()),
    }
    return jwt.encode(payload, settings.secret_key, algorithm="HS256")


def decode_access_token(token: str) -> dict[str, Any]:
    settings = get_settings()
    return jwt.decode(token, settings.secret_key, algorithms=["HS256"])


def generate_totp_secret() -> str:
    return pyotp.random_base32()


def verify_totp_code(secret: str, code: str) -> bool:
    totp = pyotp.TOTP(secret)
    return totp.verify(code, valid_window=1)


def _derive_stream_key(secret_key: str, nonce: bytes, length: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < length:
        block = hashlib.sha256(secret_key.encode("utf-8") + nonce + counter.to_bytes(4, "big")).digest()
        out.extend(block)
        counter += 1
    return bytes(out[:length])


def encrypt_sensitive_text(plaintext: str) -> str:
    """Encrypt sensitive medical/safeguarding notes at rest with authenticated stream cipher."""
    settings = get_settings()
    raw = plaintext.encode("utf-8")
    nonce = secrets.token_bytes(16)
    keystream = _derive_stream_key(settings.secret_key, nonce, len(raw))
    cipher = bytes(a ^ b for a, b in zip(raw, keystream))
    mac = hmac.new(settings.secret_key.encode("utf-8"), nonce + cipher, hashlib.sha256).digest()
    return base64.urlsafe_b64encode(nonce + mac + cipher).decode("ascii")


def decrypt_sensitive_text(ciphertext: str) -> str:
    """Verify MAC and decrypt sensitive medical/safeguarding notes."""
    settings = get_settings()
    blob = base64.urlsafe_b64decode(ciphertext.encode("ascii"))
    if len(blob) < 48:
        raise ValueError("Invalid encrypted payload")
    nonce, mac, cipher = blob[:16], blob[16:48], blob[48:]
    expected = hmac.new(settings.secret_key.encode("utf-8"), nonce + cipher, hashlib.sha256).digest()
    if not hmac.compare_digest(mac, expected):
        raise ValueError("Integrity check failed")
    keystream = _derive_stream_key(settings.secret_key, nonce, len(cipher))
    return bytes(a ^ b for a, b in zip(cipher, keystream)).decode("utf-8")
