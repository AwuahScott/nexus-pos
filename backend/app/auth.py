from datetime import datetime, timedelta, timezone
from typing import Annotated
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.database import get_db
from app import models

password_hash = PasswordHash.recommended()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/login")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return password_hash.verify(plain_password, hashed_password)

def hash_password(password: str) -> str:
    return password_hash.hash(password)

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=settings.access_token_expire_minutes)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, settings.secret_key, algorithm=settings.algorithm)

def get_or_create_platform_settings(db: Session) -> models.PlatformSettings:
    plat = db.get(models.PlatformSettings, 1)
    if not plat:
        plat = models.PlatformSettings(id=1)
        db.add(plat)
        db.commit()
        db.refresh(plat)
    return plat

def get_current_user(
    token: Annotated[str, Depends(oauth2_scheme)],
    db: Session = Depends(get_db),
) -> models.User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired login session.",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, settings.secret_key, algorithms=[settings.algorithm])
        username: str | None = payload.get("sub")
        if username is None:
            raise credentials_exception
    except jwt.PyJWTError:
        raise credentials_exception

    user = db.scalars(
        select(models.User)
        .options(selectinload(models.User.organization))
        .where(models.User.username == username)
    ).first()

    if not user or not user.is_active:
        raise credentials_exception

    # Super Admin bypasses organization subscription checks
    if user.role == "super_admin":
        return user

    plat = get_or_create_platform_settings(db)
    org = user.organization

    if not org or not org.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "ACCOUNT_SUSPENDED",
                "message": "Your business account has been suspended. Send MoMo renewal to restore access.",
                "momo_number": plat.momo_number,
                "momo_name": plat.momo_name,
                "support_whatsapp": plat.support_whatsapp,
                "monthly_price_ghs": str(plat.monthly_price_ghs),
            },
        )

       # Automatic expiration check (including grace period)
    now = datetime.now(timezone.utc)
    expires_at = org.subscription_expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    cutoff = expires_at + timedelta(days=plat.grace_period_days)
    if now > cutoff:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "SUBSCRIPTION_EXPIRED",
                "message": f"Subscription for {org.business_name} has expired. Please renew via MoMo to unlock.",
                "business_name": org.business_name,
                "expired_at": expires_at.isoformat(),
                "momo_number": plat.momo_number,
                "momo_name": plat.momo_name,
                "support_whatsapp": plat.support_whatsapp,
                "monthly_price_ghs": str(plat.monthly_price_ghs),
            },
        )

    return user


def require_admin(current_user: Annotated[models.User, Depends(get_current_user)]) -> models.User:
    if current_user.role not in ("admin", "super_admin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required for this action.",
        )
    return current_user

def require_super_admin(current_user: Annotated[models.User, Depends(get_current_user)]) -> models.User:
    if current_user.role != "super_admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Platform Super Admin access required.",
        )
    return current_user
