from datetime import datetime, timezone
from decimal import Decimal
import uuid
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app import models, schemas
from app.auth import (
    hash_password,
    verify_password,
    create_access_token,
    get_current_user,
    require_admin,
)

router = APIRouter(prefix="/api/v1", tags=["NexusPOS"])

# --- 0. AUTHENTICATION & USERS ---
@router.post("/auth/setup-admin", response_model=schemas.UserOut, status_code=status.HTTP_201_CREATED)
def setup_initial_admin(payload: schemas.UserCreate, db: Session = Depends(get_db)):
    existing_admin = db.scalars(select(models.User).where(models.User.role == "admin")).first()
    if existing_admin:
        raise HTTPException(
            status_code=403,
            detail="Initial admin already exists. Log in as Admin to create additional staff.",
        )

    admin_user = models.User(
        full_name=payload.full_name,
        username=payload.username.lower().strip(),
        hashed_password=hash_password(payload.password),
        role="admin",
        shop_id=None,
    )
    db.add(admin_user)
    db.commit()
    db.refresh(admin_user)
    return admin_user

@router.post("/auth/login", response_model=schemas.TokenResponse)
def login(
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    db: Session = Depends(get_db),
):
    user = db.scalars(
        select(models.User).where(models.User.username == form_data.username.lower().strip())
    ).first()

    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect username or password.")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account disabled. Contact shop administrator.")

    token = create_access_token({"sub": user.username, "role": user.role})
    return schemas.TokenResponse(access_token=token, user=schemas.UserOut.model_validate(user))

@router.get("/auth/me", response_model=schemas.UserOut)
def read_current_user(current_user: Annotated[models.User, Depends(get_current_user)]):
    return current_user

@router.post("/users", response_model=schemas.UserOut, status_code=status.HTTP_201_CREATED)
def create_staff_user(
    payload: schemas.UserCreate,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    if payload.role == "cashier" and not payload.shop_id:
        raise HTTPException(status_code=400, detail="Cashiers must be assigned to a specific shop_id.")

    new_user = models.User(
        full_name=payload.full_name,
        username=payload.username.lower().strip(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
        shop_id=payload.shop_id if payload.role == "cashier" else None,
    )
    db.add(new_user)
    try:
        db.commit()
        db.refresh(new_user)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="Username is already taken.")
    return new_user

@router.get("/users", response_model=list[schemas.UserOut])
def list_staff_users(
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    return db.scalars(select(models.User).order_by(models.User.id)).all()

# --- 1. SHOPS ---
@router.get("/shops", response_model=list[schemas.ShopOut])
def list_shops(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    if current_user.role == "cashier" and current_user.shop_id:
        return db.scalars(select(models.Shop).where(models.Shop.id == current_user.shop_id)).all()
    return db.scalars(select(models.Shop).order_by(models.Shop.id)).all()

@router.post("/shops", response_model=schemas.ShopOut, status_code=status.HTTP_201_CREATED)
def create_shop(
    payload: schemas.ShopCreate,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    shop = models.Shop(**payload.model_dump())
    db.add(shop)
    try:
        db.commit()
        db.refresh(shop)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="A shop with this name already exists.")
    return shop

# --- 2. PRODUCTS ---
@router.get("/products", response_model=list[schemas.ProductOut])
def list_products(
    shop_id: int = Query(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    target_shop_id = current_user.shop_id if current_user.role == "cashier" else shop_id
    stmt = (
        select(models.Product)
        .where(models.Product.shop_id == target_shop_id)
        .order_by(models.Product.id.desc())
    )
    return db.scalars(stmt).all()

@router.post("/products", response_model=schemas.ProductOut, status_code=status.HTTP_201_CREATED)
def create_product(
    payload: schemas.ProductCreate,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    shop = db.get(models.Shop, payload.shop_id)
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found.")

    product = models.Product(**payload.model_dump())
    db.add(product)
    try:
        db.commit()
        db.refresh(product)
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail=f"SKU '{payload.sku}' already exists in this branch.")
    return product

# --- 3. ATOMIC CHECKOUT & SALES ---
@router.post("/sales", response_model=schemas.SaleOut, status_code=status.HTTP_201_CREATED)
def create_sale(
    payload: schemas.SaleCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    target_shop_id = current_user.shop_id if current_user.role == "cashier" else payload.shop_id
    shop = db.get(models.Shop, target_shop_id)
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found.")

    total_amount = Decimal("0.00")
    sale_items_to_create: list[models.SaleItem] = []

    try:
        for item in payload.items:
            stmt = (
                select(models.Product)
                .where(
                    models.Product.id == item.product_id,
                    models.Product.shop_id == target_shop_id,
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
            total_amount += product.price * item.quantity

            sale_items_to_create.append(
                models.SaleItem(
                    product_id=product.id,
                    product_name=product.name,
                    quantity=item.quantity,
                    unit_price=product.price,
                )
            )

        receipt_no = f"RCP-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:5].upper()}"

        sale = models.Sale(
            shop_id=target_shop_id,
            receipt_number=receipt_no,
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

@router.get("/sales", response_model=list[schemas.SaleOut])
def list_sales(
    shop_id: int = Query(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    target_shop_id = current_user.shop_id if current_user.role == "cashier" else shop_id
    stmt = (
        select(models.Sale)
        .options(selectinload(models.Sale.items))
        .where(models.Sale.shop_id == target_shop_id)
        .order_by(models.Sale.created_at.desc())
    )
    return db.scalars(stmt).all()

# --- 4. ANALYTICS SUMMARY (ADMIN ONLY) ---
@router.get("/analytics/summary", response_model=schemas.AnalyticsSummary)
def get_analytics_summary(
    shop_id: int = Query(...),
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    today_revenue = db.scalar(
        select(func.coalesce(func.sum(models.Sale.total_amount), Decimal("0.00"))).where(
            models.Sale.shop_id == shop_id,
            models.Sale.created_at >= today_start,
        )
    )
    total_orders = db.scalar(
        select(func.count(models.Sale.id)).where(models.Sale.shop_id == shop_id)
    )
    low_stock_count = db.scalar(
        select(func.count(models.Product.id)).where(
            models.Product.shop_id == shop_id,
            models.Product.stock_qty <= models.Product.min_stock,
        )
    )

    return schemas.AnalyticsSummary(
        today_revenue=today_revenue or Decimal("0.00"),
        total_orders=total_orders or 0,
        low_stock_count=low_stock_count or 0,
    )


@router.patch("/products/{product_id}/restock", response_model=schemas.ProductOut)
def restock_product(
    product_id: int,
    payload: schemas.ProductRestock,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    product = db.get(models.Product, product_id)
    if not product:
        raise HTTPException(status_code=404, detail="Product not found.")

    product.stock_qty += payload.add_qty
    if payload.new_price is not None:
        product.price = payload.new_price

    db.commit()
    db.refresh(product)
    return product

@router.patch("/users/{user_id}/toggle-active", response_model=schemas.UserOut)
def toggle_user_active(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own admin account.")

    user = db.get(models.User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    user.is_active = not user.is_active
    db.commit()
    db.refresh(user)
    return user

@router.get("/analytics/daily-closing", response_model=schemas.DailyClosingReport)
def get_daily_closing_report(
    shop_id: int = Query(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    target_shop_id = current_user.shop_id if current_user.role == "cashier" else shop_id
    shop = db.get(models.Shop, target_shop_id)
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found.")

    today_start = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)

    rows = db.execute(
        select(
            models.Sale.payment_method,
            func.count(models.Sale.id).label("order_count"),
            func.coalesce(func.sum(models.Sale.total_amount), Decimal("0.00")).label("total_amount"),
        )
        .where(
            models.Sale.shop_id == target_shop_id,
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

