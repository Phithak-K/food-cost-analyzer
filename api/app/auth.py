import base64
import hashlib
import hmac
import json
import time
from dataclasses import dataclass
from typing import Callable

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings

ROLE_PROFILES: dict[str, tuple[str, str]] = {
    "manager": ("ผู้จัดการ (Manager)", "Manager"),
    "cashier": ("แคชเชียร์ (Cashier)", "Cashier (POS)"),
    "kitchen": ("ครัว (Kitchen)", "Kitchen (KDS)"),
}

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass(frozen=True)
class AuthUser:
    role: str
    label: str
    actor_label: str


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


def verify_role_pin(role: str, pin: str) -> bool:
    expected = settings.ROLE_PINS.get(role)
    if not expected:
        return False
    return hmac.compare_digest(pin.strip(), expected)


def create_access_token(role: str) -> tuple[str, int]:
    if role not in ROLE_PROFILES:
        raise ValueError(f"Unsupported role: {role}")
    label, actor_label = ROLE_PROFILES[role]
    now = int(time.time())
    expires_in = settings.JWT_EXPIRE_MINUTES * 60
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": role,
        "role": role,
        "label": label,
        "actorLabel": actor_label,
        "iat": now,
        "exp": now + expires_in,
    }
    header_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    signature = hmac.new(
        settings.JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256
    ).digest()
    token = f"{header_b64}.{payload_b64}.{_b64url_encode(signature)}"
    return token, expires_in


def decode_access_token(token: str) -> AuthUser:
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token format",
        )
    header_b64, payload_b64, sig_b64 = parts
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    expected_sig = _b64url_encode(
        hmac.new(
            settings.JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256
        ).digest()
    )
    if not hmac.compare_digest(sig_b64, expected_sig):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token signature",
        )

    try:
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Malformed token payload",
        ) from exc

    exp = payload.get("exp")
    if not isinstance(exp, int) or exp < int(time.time()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token expired, please sign in again",
        )

    role = str(payload.get("role") or "")
    if role not in ROLE_PROFILES:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unknown role in token",
        )
    label, actor_label = ROLE_PROFILES[role]
    return AuthUser(role=role, label=label, actor_label=actor_label)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthUser:
    if not credentials or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="กรุณาเข้าสู่ระบบด้วยรหัส PIN ก่อนดำเนินการ (Missing Bearer Token)",
        )
    return decode_access_token(credentials.credentials)


def require_roles(*allowed_roles: str) -> Callable[[AuthUser], AuthUser]:
    allowed = set(allowed_roles)

    def _checker(user: AuthUser = Depends(get_current_user)) -> AuthUser:
        if user.role not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=(
                    f"สิทธิ์ '{user.label}' ไม่ได้รับอนุญาตให้ทำรายการนี้ "
                    f"(ต้องการสิทธิ์: {', '.join(sorted(allowed))})"
                ),
            )
        return user

    return _checker
