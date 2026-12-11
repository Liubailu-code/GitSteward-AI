import base64
import hashlib
import hmac
import secrets
from datetime import datetime, timedelta, timezone
from uuid import UUID

import jwt
from cryptography.fernet import Fernet, InvalidToken

from app.core.config import settings

JWT_ISSUER = "gitsteward-ai"
_DEMO_SIGNING_KEY = secrets.token_urlsafe(48)
PASSWORD_ROUNDS = 600_000


def demo_auth_enabled() -> bool:
    return settings.demo_mode and settings.app_env.casefold() == "development"


def signing_key() -> str | None:
    secret = (settings.jwt_secret_key or "").strip()
    if len(secret.encode()) >= 32 and not secret.startswith("change-me"):
        return secret
    return _DEMO_SIGNING_KEY if demo_auth_enabled() else None


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PASSWORD_ROUNDS)
    return f"pbkdf2_sha256${salt.hex()}${digest.hex()}"


# Used for failed logins with no password record to keep the hashing work comparable.
_DUMMY_PASSWORD_HASH = f"pbkdf2_sha256${'0' * 32}${'0' * 64}"


def verify_password(password: str, encoded: str | None) -> bool:
    try:
        algorithm, salt, expected = (encoded or _DUMMY_PASSWORD_HASH).split("$")
        if algorithm != "pbkdf2_sha256":
            return False
        digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), PASSWORD_ROUNDS)
        return bool(hmac.compare_digest(digest, bytes.fromhex(expected)) and encoded)
    except ValueError:
        return False


def create_access_token(subject: UUID, secret: str) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": str(subject), "iss": JWT_ISSUER, "aud": JWT_ISSUER, "iat": now,
            "exp": now + timedelta(minutes=settings.jwt_access_token_minutes),
        },
        secret, algorithm="HS256",
    )


def decode_access_token(token: str, secret: str) -> UUID | None:
    try:
        data = jwt.decode(
            token, secret, algorithms=["HS256"], issuer=JWT_ISSUER, audience=JWT_ISSUER,
            options={"require": ["sub", "iss", "aud", "iat", "exp"]},
        )
        return UUID(data["sub"])
    except (jwt.InvalidTokenError, ValueError):
        return None


def valid_token_encryption_key(secret: str) -> bool:
    return len(secret.strip().encode()) >= 32 and not secret.startswith("change-me")


def _fernet(secret: str) -> Fernet:
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(secret.encode()).digest()))


def encrypt_token(token: str, secret: str) -> str:
    return _fernet(secret).encrypt(token.encode()).decode()


def decrypt_token(encrypted: str, secret: str) -> str | None:
    if not valid_token_encryption_key(secret):
        return None
    try:
        return _fernet(secret).decrypt(encrypted.encode()).decode()
    except InvalidToken:
        return None
