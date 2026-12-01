from fastapi import APIRouter, Depends, HTTPException, status

from app.auth import (
    ROLE_PROFILES,
    AuthUser,
    create_access_token,
    get_current_user,
    verify_role_pin,
)
from app.schemas import LoginRequest

router = APIRouter(prefix="/api/auth", tags=["Authentication & RBAC"])


@router.post("/login")
def login_with_pin(payload: LoginRequest):
    if not verify_role_pin(payload.role, payload.pin):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="รหัส PIN ไม่ถูกต้องสำหรับบทบาทที่เลือก",
        )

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
