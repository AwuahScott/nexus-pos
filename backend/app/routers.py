from datetime import datetime, timedelta, timezone,date
from decimal import Decimal
from app.ml_engine import compute_effective_price, generate_retail_insights
import math
import secrets
import uuid
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select, func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.config import settings
from app.database import get_db
from app import models, schemas
from app.auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user,
    get_or_create_platform_settings,
    require_admin,
    require_super_admin,
)

router = APIRouter(prefix="/api/v1", tags=["NexusPOS"])


# --- HELPERS ---
def as_utc(dt: datetime) -> datetime:
    """Treat naive datetimes coming back from the database as UTC, so comparisons never raise TypeError."""
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def compute_days_remaining(expires_at: datetime) -> int:
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    delta = expires_at - datetime.now(timezone.utc)
    return math.ceil(delta.total_seconds() / 86400)



def get_verified_shop(db: Session, current_user: models.User, requested_shop_id: int) -> models.Shop:
    target_shop_id = current_user.shop_id if current_user.role == "cashier" else requested_shop_id
    if not target_shop_id:
        raise HTTPException(status_code=400, detail="No branch assigned to this account.")

    shop = db.scalars(
        select(models.Shop).where(
            models.Shop.id == target_shop_id,
            models.Shop.organization_id == current_user.organization_id,
        )
    ).first()

    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found in your organization.")
    return shop


def build_org_out(db: Session, org: models.Organization) -> schemas.OrganizationOut:
    shop_count = db.scalar(select(func.count(models.Shop.id)).where(models.Shop.organization_id == org.id)) or 0
    user_count = db.scalar(select(func.count(models.User.id)).where(models.User.organization_id == org.id)) or 0
    return schemas.OrganizationOut(
        id=org.id,
        business_name=org.business_name,
        owner_phone=org.owner_phone,
        plan_name=org.plan_name,
        max_shops=org.max_shops,
        is_active=org.is_active,
        subscription_expires_at=org.subscription_expires_at,
        days_remaining=compute_days_remaining(org.subscription_expires_at),
        shop_count=shop_count,
        user_count=user_count,
        created_at=org.created_at,
    )


# --- 0. SUPER ADMIN SETUP & LOGIN ---
@router.post("/auth/setup-super-admin", response_model=schemas.UserOut, status_code=status.HTTP_201_CREATED)
def setup_super_admin(payload: schemas.SuperAdminSetupRequest, db: Session = Depends(get_db)):
    if not secrets.compare_digest(payload.platform_key, settings.platform_admin_key):
        raise HTTPException(status_code=403, detail="Invalid Platform Key.")

    existing = db.scalars(select(models.User).where(models.User.role == "super_admin")).first()
    if existing:
        raise HTTPException(status_code=403, detail="Super Admin account already exists.")

    get_or_create_platform_settings(db)
    super_user = models.User(
        organization_id=None,
        full_name=payload.full_name.strip(),
        username=payload.username.lower().strip(),
        hashed_password=hash_password(payload.password),
        role="super_admin",
        shop_id=None,
    )
    db.add(super_user)
    db.commit()
    db.refresh(super_user)
    return super_user


@router.post("/auth/login", response_model=schemas.TokenResponse)
def login(
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    db: Session = Depends(get_db),
):
    user = db.scalars(
        select(models.User)
        .options(selectinload(models.User.organization))
        .where(models.User.username == form_data.username.lower().strip())
    ).first()

    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect username or password.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Staff account disabled. Contact your administrator.")

    plat = get_or_create_platform_settings(db)

    if user.role == "super_admin":
        token = create_access_token({"sub": user.username, "role": "super_admin"})
        return schemas.TokenResponse(
            access_token=token,
            business_name="NexusPOS Platform Control",
            days_remaining=None,
            billing=schemas.PlatformSettingsOut.model_validate(plat),
            user=schemas.UserOut.model_validate(user),
        )

    org = user.organization
    if not org or not org.is_active:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "ACCOUNT_SUSPENDED",
                "message": "Your business account is suspended. Send MoMo renewal to restore access.",
                "momo_number": plat.momo_number,
                "momo_name": plat.momo_name,
                "support_whatsapp": plat.support_whatsapp,
                "monthly_price_ghs": str(plat.monthly_price_ghs),
            },
        )

    now = datetime.now(timezone.utc)
    cutoff = as_utc(org.subscription_expires_at) + timedelta(days=plat.grace_period_days)
    if now > cutoff:
        raise HTTPException(
            status_code=403,
            detail={
                "code": "SUBSCRIPTION_EXPIRED",
                "message": f"Subscription for {org.business_name} has expired. Please renew via MoMo to unlock.",
                "business_name": org.business_name,
                "expired_at": org.subscription_expires_at.isoformat(),
                "momo_number": plat.momo_number,
                "momo_name": plat.momo_name,
                "support_whatsapp": plat.support_whatsapp,
                "monthly_price_ghs": str(plat.monthly_price_ghs),
            },
        )

    token = create_access_token({"sub": user.username, "org_id": user.organization_id, "role": user.role})
    return schemas.TokenResponse(
        access_token=token,
        business_name=org.business_name,
        days_remaining=compute_days_remaining(org.subscription_expires_at),
        billing=schemas.PlatformSettingsOut.model_validate(plat),
        user=schemas.UserOut.model_validate(user),
    )


@router.get("/auth/me", response_model=schemas.UserOut)
def read_current_user(current_user: Annotated[models.User, Depends(get_current_user)]):
    return current_user


# --- 1. SUPER ADMIN PLATFORM MANAGEMENT ---
@router.get("/super/settings", response_model=schemas.PlatformSettingsOut)
def get_platform_settings(
    db: Session = Depends(get_db),
    _: models.User = Depends(require_super_admin),
):
    return get_or_create_platform_settings(db)


@router.put("/super/settings", response_model=schemas.PlatformSettingsOut)
def update_platform_settings(
    payload: schemas.PlatformSettingsUpdate,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_super_admin),
):
    plat = get_or_create_platform_settings(db)
    plat.momo_number = payload.momo_number.strip()
    plat.momo_name = payload.momo_name.strip()
    plat.support_whatsapp = payload.support_whatsapp.strip()
    plat.monthly_price_ghs = payload.monthly_price_ghs
    plat.grace_period_days = payload.grace_period_days
    db.commit()
    db.refresh(plat)
    return plat


# 1. SUPER ADMIN: CLIENT ORGANIZATIONS
@router.get("/super/organizations", response_model=schemas.PaginatedOrganizations)
def list_all_organizations(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=200),
    search: str = Query(""),
    db: Session = Depends(get_db),
    _: models.User = Depends(require_super_admin),
):
    filters = []
    if search.strip():
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                models.Organization.business_name.ilike(pattern),
                models.Organization.owner_phone.ilike(pattern),
                models.Organization.plan_name.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count(models.Organization.id)).where(*filters)) or 0
    total_pages = max(1, math.ceil(total / limit))
    offset = (page - 1) * limit

    orgs = db.scalars(
        select(models.Organization)
        .where(*filters)
        .order_by(models.Organization.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()

    results: list[schemas.OrganizationOut] = []
    for org in orgs:
        shop_count = db.scalar(select(func.count(models.Shop.id)).where(models.Shop.organization_id == org.id)) or 0
        user_count = db.scalar(select(func.count(models.User.id)).where(models.User.organization_id == org.id)) or 0
        results.append(
            schemas.OrganizationOut(
                id=org.id,
                business_name=org.business_name,
                owner_phone=org.owner_phone,
                plan_name=org.plan_name,
                max_shops=org.max_shops,
                is_active=org.is_active,
                subscription_expires_at=org.subscription_expires_at,
                days_remaining=compute_days_remaining(org.subscription_expires_at),
                shop_count=shop_count,
                user_count=user_count,
                created_at=org.created_at,
            )
        )

    return schemas.PaginatedOrganizations(
        items=results,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


@router.post("/super/organizations", response_model=schemas.OrganizationOut, status_code=status.HTTP_201_CREATED)
def onboard_client_organization(
    payload: schemas.SuperAdminOnboardOrg,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_super_admin),
):
    expires_at = datetime.now(timezone.utc) + timedelta(days=payload.initial_days)
    org = models.Organization(
        business_name=payload.business_name.strip(),
        owner_phone=payload.owner_phone.strip(),
        plan_name=payload.plan_name.strip(),
        max_shops=payload.max_shops,
        is_active=True,
        subscription_expires_at=expires_at,
    )
    db.add(org)
    try:
        db.flush()  # Gets org.id before committing
        owner = models.User(
            organization_id=org.id,
            full_name=payload.owner_full_name.strip(),
            username=payload.username.lower().strip(),
            hashed_password=hash_password(payload.password),
            role="admin",
            shop_id=None,
        )
        db.add(owner)
        db.commit()
        db.refresh(org)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Business name or admin username already exists.")
    return build_org_out(db, org)


@router.post("/super/organizations/{org_id}/extend", response_model=schemas.OrganizationOut)
def extend_organization_subscription(
    org_id: int,
    payload: schemas.SubscriptionExtendRequest,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_super_admin),
):
    org = db.get(models.Organization, org_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")

    now = datetime.now(timezone.utc)
    current_expiry = as_utc(org.subscription_expires_at)
    # If already expired, start the new period from today; otherwise stack onto the remaining days
    base_date = current_expiry if current_expiry > now else now
    org.subscription_expires_at = base_date + timedelta(days=payload.days_to_add)
    org.is_active = True
    if payload.plan_name:
        org.plan_name = payload.plan_name.strip()
    if payload.max_shops is not None:
        org.max_shops = payload.max_shops

    db.commit()
    db.refresh(org)
    return build_org_out(db, org)


@router.patch("/super/organizations/{org_id}/toggle-active", response_model=schemas.OrganizationOut)
def toggle_organization_lock(
    org_id: int,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_super_admin),
):
    org = db.get(models.Organization, org_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")

    org.is_active = not org.is_active
    db.commit()
    db.refresh(org)
    return build_org_out(db, org)

@router.delete("/super/organizations/{org_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_organization(
    org_id: int,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_super_admin),
):
    org = db.get(models.Organization, org_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")

    # 1. Clear inter-branch stock transfers referencing shops
    transfers = db.scalars(
        select(models.StockTransfer).where(models.StockTransfer.organization_id == org.id)
    ).all()
    for t in transfers:
        db.delete(t)
    db.flush()

    # 2. Clear sales & sale_items (which use ondelete="RESTRICT")
    shop_ids = db.scalars(select(models.Shop.id).where(models.Shop.organization_id == org.id)).all()
    if shop_ids:
        sales = db.scalars(select(models.Sale).where(models.Sale.shop_id.in_(shop_ids))).all()
        for sale in sales:
            db.delete(sale)
        db.flush()

    # 3. Delete organization (cascades to shops, products, and users)
    db.delete(org)
    db.commit()
    return None



# --- 2. TENANT STAFF USERS ---
@router.post("/users", response_model=schemas.UserOut, status_code=status.HTTP_201_CREATED)
def create_staff_user(
    payload: schemas.UserCreate,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    assigned_shop_id: int | None = None
    if payload.role == "cashier":
        if not payload.shop_id:
            raise HTTPException(status_code=400, detail="Cashiers must be assigned to a specific branch.")
        shop = get_verified_shop(db, current_admin, payload.shop_id)
        assigned_shop_id = shop.id

    new_user = models.User(
        organization_id=current_admin.organization_id,
        full_name=payload.full_name.strip(),
        username=payload.username.lower().strip(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
        shop_id=assigned_shop_id,
    )
    db.add(new_user)
    try:
        db.commit()
        db.refresh(new_user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Username is already taken.")
    return new_user


# 2. STAFF & ROLES
@router.get("/users", response_model=schemas.PaginatedUsers)
def list_staff_users(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=200),
    search: str = Query(""),
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    filters = [models.User.organization_id == current_admin.organization_id]
    if search.strip():
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                models.User.full_name.ilike(pattern),
                models.User.username.ilike(pattern),
                models.User.role.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count(models.User.id)).where(*filters)) or 0
    total_pages = max(1, math.ceil(total / limit))
    offset = (page - 1) * limit

    rows = db.scalars(
        select(models.User)
        .where(*filters)
        .order_by(models.User.id.desc())
        .offset(offset)
        .limit(limit)
    ).all()
    items = [schemas.UserOut.model_validate(u) for u in rows]


    return schemas.PaginatedUsers(
        items=items,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )

@router.patch("/users/{user_id}/toggle-active", response_model=schemas.UserOut)
def toggle_user_active(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    if user_id == current_admin.id:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own admin account.")

    user = db.scalars(
        select(models.User).where(
            models.User.id == user_id,
            models.User.organization_id == current_admin.organization_id,
        )
    ).first()
    if not user:
        raise HTTPException(status_code=404, detail="Staff member not found in your organization.")

    user.is_active = not user.is_active
    db.commit()
    db.refresh(user)
    return user


# --- 3. SHOPS (WITH BRANCH LIMIT ENFORCEMENT) ---
# 3. BRANCH STORES
@router.get("/shops", response_model=schemas.PaginatedShops)
def list_shops(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=200),
    search: str = Query(""),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    filters = [models.Shop.organization_id == current_user.organization_id]
    if current_user.role == "cashier" and current_user.shop_id:
        filters.append(models.Shop.id == current_user.shop_id)
    if search.strip():
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                models.Shop.name.ilike(pattern),
                models.Shop.location.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count(models.Shop.id)).where(*filters)) or 0
    total_pages = max(1, math.ceil(total / limit))
    offset = (page - 1) * limit

    rows = db.scalars(
        select(models.Shop)
        .where(*filters)
        .order_by(models.Shop.id)
        .offset(offset)
        .limit(limit)
    ).all()
    items = [schemas.ShopOut.model_validate(s) for s in rows]


    return schemas.PaginatedShops(
        items=items,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )

@router.post("/shops", response_model=schemas.ShopOut, status_code=status.HTTP_201_CREATED)
def create_shop(
    payload: schemas.ShopCreate,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    org = db.get(models.Organization, current_admin.organization_id)
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found.")

    current_shop_count = db.scalar(
        select(func.count(models.Shop.id)).where(models.Shop.organization_id == org.id)
    ) or 0
    if current_shop_count >= org.max_shops:
        raise HTTPException(
            status_code=403,
            detail=f"Plan limit reached ({org.max_shops} branch max on {org.plan_name}). Contact support to upgrade.",
        )

    shop = models.Shop(
        organization_id=org.id,
        **payload.model_dump(),
    )
    db.add(shop)
    try:
        db.commit()
        db.refresh(shop)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="You already have a branch with this name.")
    return shop


# --- 4. PRODUCTS ---
def serialize_product(product: models.Product) -> schemas.ProductOut:
    out = schemas.ProductOut.model_validate(product)
    out.effective_price = compute_effective_price(product)
    return out

# 4. INVENTORY CATALOG
@router.get("/products", response_model=schemas.PaginatedProducts)
def list_products(
    shop_id: int = Query(...),
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=500),
    search: str = Query(""),
    low_stock_only: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    shop = get_verified_shop(db, current_user, shop_id)
    filters = [models.Product.shop_id == shop.id]

    if search.strip():
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                models.Product.name.ilike(pattern),
                models.Product.sku.ilike(pattern),
                models.Product.category.ilike(pattern),
            )
        )
    if low_stock_only:
        filters.append(models.Product.stock_qty <= models.Product.min_stock)

    total = db.scalar(select(func.count(models.Product.id)).where(*filters)) or 0
    total_pages = max(1, math.ceil(total / limit))
    offset = (page - 1) * limit

    stmt = (
        select(models.Product)
        .where(*filters)
        .order_by(models.Product.id.desc())
        .offset(offset)
        .limit(limit)
    )
    items = [serialize_product(p) for p in db.scalars(stmt).all()]

    return schemas.PaginatedProducts(
        items=items,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


@router.post("/products", response_model=schemas.ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: schemas.ProductCreate,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    shop = get_verified_shop(db, current_admin, payload.shop_id)
    product = models.Product(
        shop_id=shop.id,
        sku=payload.sku.strip(),
        name=payload.name.strip(),
        category=payload.category.strip(),
        cost_price=payload.cost_price,
        price=payload.price,
        stock_qty=payload.stock_qty,
        min_stock=payload.min_stock,
        discount_percent=payload.discount_percent,
        promo_expires_at=payload.promo_expires_at,
        expiry_date=payload.expiry_date,
    )
    db.add(product)
    try:
        db.commit()
        db.refresh(product)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"SKU '{payload.sku}' already exists in this branch.")
    return serialize_product(product)

@router.put("/products/{product_id}", response_model=schemas.ProductOut)
def update_product(
    product_id: int,
    payload: schemas.ProductUpdate,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    product = db.scalars(
        select(models.Product)
        .join(models.Shop)
        .where(
            models.Product.id == product_id,
            models.Shop.organization_id == current_admin.organization_id,
        )
    ).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found in your organization.")

    product.sku = payload.sku.strip()
    product.name = payload.name.strip()
    product.category = payload.category.strip()
    product.cost_price = payload.cost_price
    product.price = payload.price
    product.stock_qty = payload.stock_qty
    product.min_stock = payload.min_stock
    product.discount_percent = payload.discount_percent
    product.promo_expires_at = payload.promo_expires_at
    product.expiry_date = payload.expiry_date

    try:
        db.commit()
        db.refresh(product)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"SKU '{payload.sku}' already exists in this branch.")
    return serialize_product(product)

@router.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(
    product_id: int,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    product = db.scalars(
        select(models.Product)
        .join(models.Shop)
        .where(
            models.Product.id == product_id,
            models.Shop.organization_id == current_admin.organization_id,
        )
    ).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found in your organization.")

    db.delete(product)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=400,
            detail="Cannot delete this product because it is already linked to past sales receipts. Set its stock to 0 instead.",
        )
    return None

@router.patch("/products/{product_id}/restock", response_model=schemas.ProductOut)
def restock_product(
    product_id: int,
    payload: schemas.ProductRestock,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    product = db.scalars(
        select(models.Product)
        .join(models.Shop)
        .where(
            models.Product.id == product_id,
            models.Shop.organization_id == current_admin.organization_id,
        )
    ).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found in your organization.")

    product.stock_qty += payload.add_qty
    if payload.new_price is not None:
        product.price = payload.new_price

    db.commit()
    db.refresh(product)
    return serialize_product(product)



# --- 5. ATOMIC CHECKOUT & SALES ---
@router.post("/sales", response_model=schemas.SaleOut, status_code=status.HTTP_201_CREATED)
def create_sale(
    payload: schemas.SaleCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    shop = get_verified_shop(db, current_user, payload.shop_id)

    # Prevent duplicate receipts if an offline sync retries over a flickering connection
    if payload.idempotency_key:
        existing_sale = db.scalars(
            select(models.Sale)
            .options(selectinload(models.Sale.items))
            .where(
                models.Sale.shop_id == shop.id,
                models.Sale.idempotency_key == payload.idempotency_key,
            )
        ).first()
        if existing_sale:
            return existing_sale

    total_amount = Decimal("0.00")
    sale_items_to_create: list[models.SaleItem] = []

    try:
        for item in payload.items:
            stmt = (
                select(models.Product)
                .where(
                    models.Product.id == item.product_id,
                    models.Product.shop_id == shop.id,
                )
                .with_for_update()
            )
            product = db.scalars(stmt).first()

            if not product:
                raise HTTPException(status_code=404, detail=f"Product ID {item.product_id} not found in this branch.")
            if product.stock_qty < item.quantity:
                raise HTTPException(
                    status_code=400,
                    detail=f"Insufficient stock for '{product.name}' (Available: {product.stock_qty}).",
                )

            product.stock_qty -= item.quantity

            # Automatic Shoprite/Melcom promo price calculation
            effective_unit_price = compute_effective_price(product)
            discount_per_unit = product.price - effective_unit_price
            line_discount = discount_per_unit * item.quantity
            total_amount += effective_unit_price * item.quantity

            sale_items_to_create.append(
                models.SaleItem(
                    product_id=product.id,
                    product_name=product.name,
                    quantity=item.quantity,
                    unit_price=effective_unit_price,
                    unit_cost=product.cost_price,
                    discount_amount=line_discount,
                )
            )

        receipt_no = f"RCP-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"

        sale = models.Sale(
            shop_id=shop.id,
            receipt_number=receipt_no,
            idempotency_key=payload.idempotency_key,
            payment_method=payload.payment_method,
            total_amount=total_amount,
            items=sale_items_to_create,
        )
        db.add(sale)
        db.commit()
        db.refresh(sale)

        return db.scalars(
            select(models.Sale)
            .options(selectinload(models.Sale.items))
            .where(models.Sale.id == sale.id)
        ).one()

    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Checkout failed: {str(exc)}")





# 5. SALES LEDGER
@router.get("/sales", response_model=schemas.PaginatedSales)
def list_sales(
    shop_id: int = Query(...),
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=200),
    search: str = Query(""),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    shop = get_verified_shop(db, current_user, shop_id)
    filters = [models.Sale.shop_id == shop.id]

    if search.strip():
        pattern = f"%{search.strip()}%"
        filters.append(
            or_(
                models.Sale.receipt_number.ilike(pattern),
                models.Sale.payment_method.ilike(pattern),
            )
        )

    total = db.scalar(select(func.count(models.Sale.id)).where(*filters)) or 0
    total_pages = max(1, math.ceil(total / limit))
    offset = (page - 1) * limit

    stmt = (
        select(models.Sale)
        .options(selectinload(models.Sale.items))
        .where(*filters)
        .order_by(models.Sale.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    rows = db.scalars(stmt).all()
    items = [schemas.SaleOut.model_validate(s) for s in rows]


    return schemas.PaginatedSales(
        items=items,
        total=total,
        page=page,
        limit=limit,
        total_pages=total_pages,
    )


# --- 6. ANALYTICS & DAILY CLOSING REPORT ---
@router.get("/analytics/summary", response_model=schemas.AnalyticsSummary)
def get_analytics_summary(
    shop_id: int = Query(...),
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    shop = get_verified_shop(db, current_admin, shop_id)
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    today_revenue = db.scalar(
        select(func.coalesce(func.sum(models.Sale.total_amount), Decimal("0.00"))).where(
            models.Sale.shop_id == shop.id,
            models.Sale.created_at >= today_start,
        )
    )
    total_orders = db.scalar(
        select(func.count(models.Sale.id)).where(models.Sale.shop_id == shop.id)
    )
    low_stock_count = db.scalar(
        select(func.count(models.Product.id)).where(
            models.Product.shop_id == shop.id,
            models.Product.stock_qty <= models.Product.min_stock,
        )
    )

    return schemas.AnalyticsSummary(
        today_revenue=today_revenue or Decimal("0.00"),
        total_orders=total_orders or 0,
        low_stock_count=low_stock_count or 0,
    )


@router.get("/analytics/daily-closing", response_model=schemas.DailyClosingReport)
def get_daily_closing_report(
    shop_id: int = Query(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    shop = get_verified_shop(db, current_user, shop_id)
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    rows = db.execute(
        select(
            models.Sale.payment_method,
            func.count(models.Sale.id).label("order_count"),
            func.coalesce(func.sum(models.Sale.total_amount), Decimal("0.00")).label("total_amount"),
        )
        .where(
            models.Sale.shop_id == shop.id,
            models.Sale.created_at >= today_start,
        )
        .group_by(models.Sale.payment_method)
    ).all()

    breakdown = [
        schemas.PaymentBreakdownItem(
            payment_method=row.payment_method,
            order_count=row.order_count,
            total_amount=row.total_amount,
        )
        for row in rows
    ]

    total_orders = sum(item.order_count for item in breakdown)
    total_revenue = sum((item.total_amount for item in breakdown), Decimal("0.00"))

    return schemas.DailyClosingReport(
        shop_id=shop.id,
        shop_name=shop.name,
        report_date=today_start.strftime("%Y-%m-%d"),
        total_orders=total_orders,
        total_revenue=total_revenue,
        breakdown=breakdown,
    )

@router.patch("/auth/change-password")
def change_own_password(
    payload: schemas.PasswordChangeSelf,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")

    current_user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully."}

@router.patch("/users/{user_id}/reset-password")
def admin_reset_staff_password(
    user_id: int,
    payload: schemas.PasswordResetAdmin,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    user = db.scalars(
        select(models.User).where(
            models.User.id == user_id,
            models.User.organization_id == current_admin.organization_id,
        )
    ).first()
    if not user:
        raise HTTPException(status_code=404, detail="Staff member not found in your organization.")

    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"message": f"Password reset for {user.username}."}

@router.patch("/super/organizations/{org_id}/reset-owner-password")
def super_admin_reset_owner_password(
    org_id: int,
    payload: schemas.PasswordResetAdmin,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_super_admin),
):
    owner = db.scalars(
        select(models.User).where(
            models.User.organization_id == org_id,
            models.User.role == "admin",
        )
    ).first()
    if not owner:
        raise HTTPException(status_code=404, detail="Owner account not found for this organization.")

    owner.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"message": f"Owner password reset for {owner.username}."}


# def serialize_product(product: models.Product) -> schemas.ProductOut:
#     out = schemas.ProductOut.model_validate(product)
#     out.effective_price = compute_effective_price(product)
#     return out


@router.get("/analytics/insights", response_model=schemas.RetailInsightsResponse)
def get_retail_ai_insights(
    shop_id: int = Query(...),
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    shop = get_verified_shop(db, current_admin, shop_id)
    return generate_retail_insights(db, shop.id)

@router.post("/products/{product_id}/apply-markdown", response_model=schemas.ProductOut)
def apply_expiry_markdown(
    product_id: int,
    discount_percent: Decimal = Query(..., gt=0, le=100),
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    product = db.scalars(
        select(models.Product)
        .join(models.Shop)
        .where(
            models.Product.id == product_id,
            models.Shop.organization_id == current_admin.organization_id,
        )
    ).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found in your organization.")

    product.discount_percent = discount_percent
    if product.expiry_date:
        product.promo_expires_at = datetime.combine(
            product.expiry_date, datetime.max.time(), tzinfo=timezone.utc
        )
    db.commit()
    db.refresh(product)
    return serialize_product(product)

# --- 7. ATOMIC INTER-BRANCH STOCK TRANSFERS (ZERO DUPLICATES) ---
@router.post("/transfers", response_model=schemas.StockTransferOut, status_code=status.HTTP_201_CREATED)
def transfer_stock_between_branches(
    payload: schemas.StockTransferCreate,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    if payload.from_shop_id == payload.to_shop_id:
        raise HTTPException(status_code=400, detail="Source and destination branches must be different.")

    from_shop = get_verified_shop(db, current_admin, payload.from_shop_id)
    to_shop = get_verified_shop(db, current_admin, payload.to_shop_id)

    try:
        # Lock source product row to prevent concurrent over-transfers
        source_product = db.scalars(
            select(models.Product)
            .where(
                models.Product.id == payload.product_id,
                models.Product.shop_id == from_shop.id,
            )
            .with_for_update()
        ).first()

        if not source_product:
            raise HTTPException(status_code=404, detail="Product not found in the source branch.")
        if source_product.stock_qty < payload.quantity:
            raise HTTPException(
                status_code=400,
                detail=f"Insufficient stock in {from_shop.name} (Available: {source_product.stock_qty}).",
            )

        # Deduct from source branch
        source_product.stock_qty -= payload.quantity

        # Match destination product strictly by SKU (or create once if missing — never duplicates)
        dest_product = db.scalars(
            select(models.Product)
            .where(
                models.Product.shop_id == to_shop.id,
                func.lower(models.Product.sku) == source_product.sku.lower(),
            )
            .with_for_update()
        ).first()

        if dest_product:
            dest_product.stock_qty += payload.quantity
        else:
            dest_product = models.Product(
                shop_id=to_shop.id,
                sku=source_product.sku,
                name=source_product.name,
                category=source_product.category,
                cost_price=source_product.cost_price,
                price=source_product.price,
                stock_qty=payload.quantity,
                min_stock=source_product.min_stock,
                discount_percent=source_product.discount_percent,
                promo_expires_at=source_product.promo_expires_at,
                expiry_date=source_product.expiry_date,
            )
            db.add(dest_product)

        ref = f"TRF-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"
        transfer = models.StockTransfer(
            organization_id=current_admin.organization_id,
            transfer_reference=ref,
            from_shop_id=from_shop.id,
            to_shop_id=to_shop.id,
            sku=source_product.sku,
            product_name=source_product.name,
            quantity=payload.quantity,
            notes=payload.notes.strip(),
            created_by=current_admin.full_name,
        )
        db.add(transfer)
        db.commit()
        db.refresh(transfer)

        return schemas.StockTransferOut(
            id=transfer.id,
            transfer_reference=transfer.transfer_reference,
            from_shop_id=from_shop.id,
            from_shop_name=from_shop.name,
            to_shop_id=to_shop.id,
            to_shop_name=to_shop.name,
            sku=transfer.sku,
            product_name=transfer.product_name,
            quantity=transfer.quantity,
            notes=transfer.notes,
            created_by=transfer.created_by,
            created_at=transfer.created_at,
        )
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Transfer failed: {str(exc)}")

@router.get("/transfers", response_model=list[schemas.StockTransferOut])
def list_stock_transfers(
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    shops = db.scalars(
        select(models.Shop).where(models.Shop.organization_id == current_admin.organization_id)
    ).all()
    shop_map = {s.id: s.name for s in shops}

    transfers = db.scalars(
        select(models.StockTransfer)
        .where(models.StockTransfer.organization_id == current_admin.organization_id)
        .order_by(models.StockTransfer.created_at.desc())
        .limit(50)
    ).all()

    return [
        schemas.StockTransferOut(
            id=t.id,
            transfer_reference=t.transfer_reference,
            from_shop_id=t.from_shop_id,
            from_shop_name=shop_map.get(t.from_shop_id, f"Branch #{t.from_shop_id}"),
            to_shop_id=t.to_shop_id,
            to_shop_name=shop_map.get(t.to_shop_id, f"Branch #{t.to_shop_id}"),
            sku=t.sku,
            product_name=t.product_name,
            quantity=t.quantity,
            notes=t.notes,
            created_by=t.created_by,
            created_at=t.created_at,
        )
        for t in transfers
    ]

# --- 8. GRAPHICAL REVENUE & GROSS PROFIT TRENDS ---
@router.get("/analytics/trends", response_model=list[schemas.DailyTrendPoint])
def get_sales_trends(
    shop_id: int = Query(...),
    days: int = Query(7, ge=7, le=60),
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    shop = get_verified_shop(db, current_admin, shop_id)
    today = datetime.now(timezone.utc).date()
    start_day = today - timedelta(days=days - 1)
    start_dt = datetime.combine(start_day, datetime.min.time(), tzinfo=timezone.utc)

    sales = db.scalars(
        select(models.Sale)
        .options(selectinload(models.Sale.items))
        .where(models.Sale.shop_id == shop.id, models.Sale.created_at >= start_dt)
    ).all()

    buckets: dict[str, dict] = {}
    for i in range(days):
        d_str = (start_day + timedelta(days=i)).isoformat()
        buckets[d_str] = {"revenue": Decimal("0.00"), "profit": Decimal("0.00"), "orders": 0}

    for s in sales:
        s_date = s.created_at.date().isoformat()
        if s_date in buckets:
            buckets[s_date]["revenue"] += s.total_amount
            buckets[s_date]["orders"] += 1
            cogs = sum((item.unit_cost * item.quantity for item in s.items), Decimal("0.00"))
            buckets[s_date]["profit"] += (s.total_amount - cogs)

    return [
        schemas.DailyTrendPoint(
            date=d_str,
            revenue=vals["revenue"],
            gross_profit=vals["profit"],
            order_count=vals["orders"],
        )
        for d_str, vals in buckets.items()
    ]

# --- 9. DATE-RANGE ACCOUNTING & PROFIT REPORT ---
@router.get("/reports/sales-summary", response_model=schemas.DateRangeReportResponse)
def get_date_range_accounting_report(
    shop_id: int = Query(...),
    start_date: date = Query(...),
    end_date: date = Query(...),
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(require_admin),
):
    if end_date < start_date:
        raise HTTPException(status_code=400, detail="End date cannot be earlier than start date.")

    shop = get_verified_shop(db, current_admin, shop_id)
    start_dt = datetime.combine(start_date, datetime.min.time(), tzinfo=timezone.utc)
    end_dt = datetime.combine(end_date, datetime.max.time(), tzinfo=timezone.utc)

    sales = db.scalars(
        select(models.Sale)
        .options(selectinload(models.Sale.items))
        .where(
            models.Sale.shop_id == shop.id,
            models.Sale.created_at >= start_dt,
            models.Sale.created_at <= end_dt,
        )
    ).all()

    gross_revenue = Decimal("0.00")
    total_discounts = Decimal("0.00")
    total_cogs = Decimal("0.00")
    pay_map: dict[str, dict] = {}
    prod_map: dict[str, dict] = {}

    for s in sales:
        gross_revenue += s.total_amount
        pm = pay_map.setdefault(s.payment_method, {"count": 0, "amount": Decimal("0.00")})
        pm["count"] += 1
        pm["amount"] += s.total_amount

        for item in s.items:
            line_rev = item.unit_price * item.quantity
            line_cost = item.unit_cost * item.quantity
            total_discounts += item.discount_amount
            total_cogs += line_cost

            p_entry = prod_map.setdefault(
                item.product_name,
                {"qty": 0, "rev": Decimal("0.00"), "profit": Decimal("0.00")},
            )
            p_entry["qty"] += item.quantity
            p_entry["rev"] += line_rev
            p_entry["profit"] += (line_rev - line_cost)

    gross_profit = gross_revenue - total_cogs
    margin = round(float((gross_profit / gross_revenue) * 100), 1) if gross_revenue > 0 else 0.0

    payment_breakdown = [
        schemas.PaymentBreakdownItem(
            payment_method=method,
            order_count=vals["count"],
            total_amount=vals["amount"],
        )
        for method, vals in pay_map.items()
    ]

    top_products = sorted(
        [
            schemas.TopProductMetric(
                product_name=name,
                units_sold=vals["qty"],
                revenue=vals["rev"],
                gross_profit=vals["profit"],
            )
            for name, vals in prod_map.items()
        ],
        key=lambda x: x.revenue,
        reverse=True,
    )[:10]

    return schemas.DateRangeReportResponse(
        shop_id=shop.id,
        shop_name=shop.name,
        start_date=start_date.isoformat(),
        end_date=end_date.isoformat(),
        total_orders=len(sales),
        gross_revenue=gross_revenue,
        total_discounts=total_discounts,
        total_cogs=total_cogs,
        gross_profit=gross_profit,
        profit_margin_percent=margin,
        payment_breakdown=payment_breakdown,
        top_products=top_products,
    )

