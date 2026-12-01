import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Request, status

from app.auth import (
    ROLE_PROFILES,
    AuthUser,
    create_access_token,
    get_current_user,
    verify_role_pin,
)
from app.schemas import LoginRequest

router = APIRouter(prefix="/api/auth", tags=["Authentication & RBAC"])

MAX_FAILED_LOGIN_ATTEMPTS = 5
LOGIN_WINDOW_SECONDS = 60
_failed_login_attempts: dict[tuple[str, str], deque[float]] = defaultdict(deque)


def reset_login_rate_limit() -> None:
    _failed_login_attempts.clear()


def _prune_old_attempts(bucket: deque[float], now: float) -> None:
    cutoff = now - LOGIN_WINDOW_SECONDS
    while bucket and bucket[0] < cutoff:
        bucket.popleft()


@router.post("/login")
def login_with_pin(payload: LoginRequest, request: Request):
    client_ip = request.client.host if request.client else "unknown"
    key = (client_ip, payload.role)
    now = time.monotonic()
    bucket = _failed_login_attempts[key]
    _prune_old_attempts(bucket, now)

    if len(bucket) >= MAX_FAILED_LOGIN_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="ลองใส่รหัส PIN ผิดเกินกำหนด กรุณารอ 1 นาทีแล้วลองใหม่",
            headers={"Retry-After": str(LOGIN_WINDOW_SECONDS)},
        )

    if not verify_role_pin(payload.role, payload.pin):
        bucket.append(now)
        remaining = max(0, MAX_FAILED_LOGIN_ATTEMPTS - len(bucket))
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"รหัส PIN ไม่ถูกต้องสำหรับบทบาทที่เลือก (เหลือโอกาสอีก {remaining} ครั้ง)",
        )

    bucket.clear()
    token, expires_in = create_access_token(payload.role)
    label, actor_label = ROLE_PROFILES[payload.role]
    return {
        "success": True,
        "accessToken": token,
        "tokenType": "bearer",
        "expiresIn": expires_in,
        "user": {
            "role": payload.role,
            "label": label,
            "actorLabel": actor_label,
        },
    }


@router.get("/me")
def get_authenticated_user(user: AuthUser = Depends(get_current_user)):
    return {
        "success": True,
        "user": {
            "role": user.role,
            "label": user.label,
            "actorLabel": user.actor_label,
        },
    }
