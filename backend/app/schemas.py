from datetime import datetime
from decimal import Decimal
from typing import List
from pydantic import BaseModel, Field, ConfigDict

# --- ONBOARDING & AUTH SCHEMAS ---
class BusinessRegisterRequest(BaseModel):
    platform_key: str = Field(..., min_length=4)
    business_name: str = Field(..., min_length=2, max_length=150)
    owner_full_name: str = Field(..., min_length=2, max_length=120)
    username: str = Field(..., min_length=3, max_length=60)
    password: str = Field(..., min_length=6)

class UserCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    username: str = Field(..., min_length=3, max_length=60)
    password: str = Field(..., min_length=6)
    role: str = Field(default="cashier", pattern="^(admin|cashier)$")
    shop_id: int | None = None

class UserOut(BaseModel):
    id: int
    organization_id: int
    full_name: str
    username: str
    role: str
    shop_id: int | None
    is_active: bool
    model_config = ConfigDict(from_attributes=True)

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    business_name: str
    user: UserOut

# --- SHOP SCHEMAS ---
class ShopCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    location: str = Field(..., min_length=2, max_length=200)
    status: str = Field(default="Active", max_length=20)

class ShopOut(ShopCreate):
    id: int
    organization_id: int
    model_config = ConfigDict(from_attributes=True)

# --- PRODUCT SCHEMAS ---
class ProductCreate(BaseModel):
    shop_id: int
    sku: str = Field(..., min_length=2, max_length=50)
    name: str = Field(..., min_length=2, max_length=200)
    category: str = Field(..., min_length=2, max_length=80)
    price: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    stock_qty: int = Field(..., ge=0)
    min_stock: int = Field(default=5, ge=0)

class ProductRestock(BaseModel):
    add_qty: int = Field(..., ge=0)
    new_price: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)

class ProductUpdate(BaseModel):
    sku: str = Field(..., min_length=2, max_length=50)
    name: str = Field(..., min_length=2, max_length=200)
    category: str = Field(..., min_length=2, max_length=80)
    price: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    stock_qty: int = Field(..., ge=0)
    min_stock: int = Field(default=5, ge=0)


class ProductOut(ProductCreate):
    id: int
    model_config = ConfigDict(from_attributes=True)

# --- SALE & CHECKOUT SCHEMAS ---
class SaleItemCreate(BaseModel):
    product_id: int
    quantity: int = Field(..., gt=0)

class SaleCreate(BaseModel):
    shop_id: int
    payment_method: str = Field(..., min_length=2, max_length=50)
    items: List[SaleItemCreate] = Field(..., min_length=1)

class SaleItemOut(BaseModel):
    id: int
    product_id: int
    product_name: str
    quantity: int
    unit_price: Decimal
    model_config = ConfigDict(from_attributes=True)

class SaleOut(BaseModel):
    id: int
    shop_id: int
    receipt_number: str
    payment_method: str
    total_amount: Decimal
    created_at: datetime
    items: List[SaleItemOut]
    model_config = ConfigDict(from_attributes=True)

# --- ANALYTICS & SHIFT CLOSING SCHEMAS ---
class AnalyticsSummary(BaseModel):
    today_revenue: Decimal
    total_orders: int
    low_stock_count: int

class PaymentBreakdownItem(BaseModel):
    payment_method: str
    order_count: int
    total_amount: Decimal

class DailyClosingReport(BaseModel):
    shop_id: int
    shop_name: str
    report_date: str
    total_orders: int
    total_revenue: Decimal
    breakdown: List[PaymentBreakdownItem]
