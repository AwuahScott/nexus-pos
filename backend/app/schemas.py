from datetime import datetime,date
from decimal import Decimal
from typing import List
from pydantic import BaseModel, Field, ConfigDict

# --- PLATFORM SETTINGS & SUPER ADMIN SCHEMAS ---
class PlatformSettingsOut(BaseModel):
    momo_number: str
    momo_name: str
    support_whatsapp: str
    monthly_price_ghs: Decimal
    grace_period_days: int
    model_config = ConfigDict(from_attributes=True)

class PlatformSettingsUpdate(BaseModel):
    momo_number: str = Field(..., min_length=10, max_length=30)
    momo_name: str = Field(..., min_length=2, max_length=120)
    support_whatsapp: str = Field(..., min_length=10, max_length=30)
    monthly_price_ghs: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    grace_period_days: int = Field(..., ge=0, le=30)

class SuperAdminSetupRequest(BaseModel):
    platform_key: str = Field(..., min_length=4)
    full_name: str = Field(..., min_length=2, max_length=120)
    username: str = Field(..., min_length=3, max_length=60)
    password: str = Field(..., min_length=6)

class SuperAdminOnboardOrg(BaseModel):
    business_name: str = Field(..., min_length=2, max_length=150)
    owner_phone: str = Field(default="", max_length=30)
    plan_name: str = Field(default="Standard", max_length=50)
    max_shops: int = Field(default=1, ge=1, le=50)
    initial_days: int = Field(default=30, ge=1, le=730)
    owner_full_name: str = Field(..., min_length=2, max_length=120)
    username: str = Field(..., min_length=3, max_length=60)
    password: str = Field(..., min_length=6)

class SubscriptionExtendRequest(BaseModel):
    days_to_add: int = Field(..., ge=1, le=730)
    plan_name: str | None = None
    max_shops: int | None = Field(default=None, ge=1, le=50)

class OrganizationOut(BaseModel):
    id: int
    business_name: str
    owner_phone: str
    plan_name: str
    max_shops: int
    is_active: bool
    subscription_expires_at: datetime
    days_remaining: int
    shop_count: int
    user_count: int
    created_at: datetime

# --- AUTH & STAFF SCHEMAS ---
class UserCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    username: str = Field(..., min_length=3, max_length=60)
    password: str = Field(..., min_length=6)
    role: str = Field(default="cashier", pattern="^(admin|cashier)$")
    shop_id: int | None = None

class UserOut(BaseModel):
    id: int
    organization_id: int | None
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
    days_remaining: int | None = None
    billing: PlatformSettingsOut | None = None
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
    cost_price: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=10, decimal_places=2)
    price: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    stock_qty: int = Field(..., ge=0)
    min_stock: int = Field(default=5, ge=0)
    discount_percent: Decimal = Field(default=Decimal("0.00"), ge=0, le=100, max_digits=5, decimal_places=2)
    promo_expires_at: datetime | None = None
    expiry_date: date | None = None


class ProductUpdate(BaseModel):
    sku: str = Field(..., min_length=2, max_length=50)
    name: str = Field(..., min_length=2, max_length=200)
    category: str = Field(..., min_length=2, max_length=80)
    cost_price: Decimal = Field(default=Decimal("0.00"), ge=0, max_digits=10, decimal_places=2)
    price: Decimal = Field(..., gt=0, max_digits=10, decimal_places=2)
    stock_qty: int = Field(..., ge=0)
    min_stock: int = Field(default=5, ge=0)
    discount_percent: Decimal = Field(default=Decimal("0.00"), ge=0, le=100, max_digits=5, decimal_places=2)
    promo_expires_at: datetime | None = None
    expiry_date: date | None = None


class ProductRestock(BaseModel):
    add_qty: int = Field(..., ge=0)
    new_price: Decimal | None = Field(default=None, gt=0, max_digits=10, decimal_places=2)

class ProductOut(ProductCreate):
    id: int
    effective_price: Decimal = Decimal("0.00")
    model_config = ConfigDict(from_attributes=True)

# --- SALE & CHECKOUT SCHEMAS ---
class SaleItemCreate(BaseModel):
    product_id: int
    quantity: int = Field(..., gt=0)

class SaleCreate(BaseModel):
    shop_id: int
    payment_method: str = Field(..., min_length=2, max_length=50)
    items: List[SaleItemCreate] = Field(..., min_length=1)
    idempotency_key: str | None = Field(default=None, max_length=80)


class SaleItemOut(BaseModel):
    id: int
    product_id: int
    product_name: str
    quantity: int
    unit_price: Decimal
    unit_cost: Decimal = Decimal("0.00")
    discount_amount: Decimal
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

# --- RETAIL INTELLIGENCE & ML SCHEMAS ---
class RestockRecommendation(BaseModel):
    product_id: int
    sku: str
    name: str
    category: str
    current_stock: int
    daily_velocity: float
    days_until_stockout: float | None
    suggested_reorder_qty: int
    urgency: str  # "CRITICAL", "WARNING", "HEALTHY"

class ExpiryAlertItem(BaseModel):
    product_id: int
    sku: str
    name: str
    stock_qty: int
    expiry_date: date
    days_to_expiry: int
    current_discount: Decimal
    suggested_markdown_percent: Decimal

class BasketPairRecommendation(BaseModel):
    item_a: str
    item_b: str
    co_occurrence_count: int
    confidence_percent: float
    lift_score: float

class RetailInsightsResponse(BaseModel):
    restock_recommendations: List[RestockRecommendation]
    expiry_alerts: List[ExpiryAlertItem]
    market_basket_pairs: List[BasketPairRecommendation]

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

class PasswordChangeSelf(BaseModel):
    current_password: str = Field(..., min_length=6)
    new_password: str = Field(..., min_length=6)

class PasswordResetAdmin(BaseModel):
    new_password: str = Field(..., min_length=6)


class PaginatedProducts(BaseModel):
    items: List[ProductOut]
    total: int
    page: int
    limit: int
    total_pages: int

class PaginatedSales(BaseModel):
    items: List[SaleOut]
    total: int
    page: int
    limit: int
    total_pages: int

class PaginatedOrganizations(BaseModel):
    items: List[OrganizationOut]
    total: int
    page: int
    limit: int
    total_pages: int

class PaginatedUsers(BaseModel):
    items: List[UserOut]
    total: int
    page: int
    limit: int
    total_pages: int

class PaginatedShops(BaseModel):
    items: List[ShopOut]
    total: int
    page: int
    limit: int
    total_pages: int

# --- INTER-BRANCH STOCK TRANSFER SCHEMAS ---
class StockTransferCreate(BaseModel):
    from_shop_id: int
    to_shop_id: int
    product_id: int
    quantity: int = Field(..., gt=0)
    notes: str = Field(default="", max_length=255)

class StockTransferOut(BaseModel):
    id: int
    transfer_reference: str
    from_shop_id: int
    from_shop_name: str
    to_shop_id: int
    to_shop_name: str
    sku: str
    product_name: str
    quantity: int
    notes: str
    created_by: str
    created_at: datetime

# --- GRAPHICAL TRENDS & DATE-RANGE ACCOUNTING REPORT ---
class DailyTrendPoint(BaseModel):
    date: str
    revenue: Decimal
    gross_profit: Decimal
    order_count: int

class TopProductMetric(BaseModel):
    product_name: str
    units_sold: int
    revenue: Decimal
    gross_profit: Decimal

class DateRangeReportResponse(BaseModel):
    shop_id: int
    shop_name: str
    start_date: str
    end_date: str
    total_orders: int
    gross_revenue: Decimal
    total_discounts: Decimal
    total_cogs: Decimal
    gross_profit: Decimal
    profit_margin_percent: float
    payment_breakdown: List[PaymentBreakdownItem]
    top_products: List[TopProductMetric]


