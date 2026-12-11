from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import create_access_token, demo_auth_enabled, signing_key, verify_password
from app.db.models import User
from app.db.session import get_db
from app.schemas.auth import AuthLoginRequest, AuthResponse, AuthUser, DemoLoginRequest
from app.services.permissions import current_user

router = APIRouter()


def _response(user: User, response: Response) -> AuthResponse:
    key = signing_key()
    if key is None:
        raise HTTPException(status_code=503, detail="JWT 签名密钥尚未配置")
    response.headers["Cache-Control"] = "no-store"
    return AuthResponse(access_token=create_access_token(user.id, key), user=AuthUser.model_validate(user))


@router.get("/config")
def auth_config() -> dict[str, bool]:
    return {"demo_enabled": demo_auth_enabled()}


@router.post("/login", response_model=AuthResponse)
def login(payload: AuthLoginRequest, response: Response, db: Session = Depends(get_db)) -> AuthResponse:
    user = db.scalar(select(User).where(User.email == payload.email.strip().casefold(), User.is_demo.is_(False)))
    valid = verify_password(payload.password, user.password_hash if user else None)
    if not valid or user is None or not user.is_active:
        raise HTTPException(status_code=401, detail="邮箱或密码错误")
    return _response(user, response)


@router.post("/demo", response_model=AuthResponse)
def demo_login(payload: DemoLoginRequest, response: Response, db: Session = Depends(get_db)) -> AuthResponse:
    if not demo_auth_enabled():
        raise HTTPException(status_code=404, detail="演示登录已关闭")
    email = f"demo-{payload.role}@gitsteward.invalid"
    query = select(User).where(User.email == email, User.is_demo.is_(True))
    user = db.scalar(query)
    if user is None:
        user = User(name=f"Demo {payload.role}", email=email, role=payload.role, is_demo=True)
        db.add(user)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            user = db.scalar(query)
            if user is None:
                raise HTTPException(status_code=409, detail="演示账户标识已被使用")
    if not user.is_active or user.role != payload.role:
        raise HTTPException(status_code=403, detail="演示账户不可用")
    return _response(user, response)


@router.get("/me", response_model=AuthUser)
def me(user: User = Depends(current_user)) -> User:
    return user
