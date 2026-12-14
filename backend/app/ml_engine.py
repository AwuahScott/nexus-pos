from collections import Counter
from datetime import datetime, timezone, timedelta, date
from decimal import Decimal
from itertools import combinations
from sqlalchemy import select, func
from sqlalchemy.orm import Session, selectinload

from app import models, schemas

def compute_effective_price(product: models.Product) -> Decimal:
    now = datetime.now(timezone.utc)
    if product.discount_percent and product.discount_percent > Decimal("0.00"):
        expires = product.promo_expires_at
        if expires is None:
            discount = (product.price * product.discount_percent / Decimal("100")).quantize(Decimal("0.01"))
            return max(Decimal("0.01"), product.price - discount)
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        if now <= expires:
            discount = (product.price * product.discount_percent / Decimal("100")).quantize(Decimal("0.01"))
            return max(Decimal("0.01"), product.price - discount)
    return product.price

def generate_retail_insights(db: Session, shop_id: int) -> schemas.RetailInsightsResponse:
    now = datetime.now(timezone.utc)
    today = now.date()
    lookback_days = 14
    since_date = now - timedelta(days=lookback_days)

    products = db.scalars(select(models.Product).where(models.Product.shop_id == shop_id)).all()

    # 1. DEMAND FORECASTING & RESTOCK RECOMMENDATIONS
    velocity_rows = db.execute(
        select(
            models.SaleItem.product_id,
            func.coalesce(func.sum(models.SaleItem.quantity), 0).label("units_sold"),
        )
        .join(models.Sale)
        .where(models.Sale.shop_id == shop_id, models.Sale.created_at >= since_date)
        .group_by(models.SaleItem.product_id)
    ).all()

    sold_map = {row.product_id: int(row.units_sold) for row in velocity_rows}
    restock_list: list[schemas.RestockRecommendation] = []

    for prod in products:
        units_sold = sold_map.get(prod.id, 0)
        daily_vel = round(units_sold / lookback_days, 2)

        if daily_vel > 0:
            days_left = round(prod.stock_qty / daily_vel, 1)
            # Target a 14-day safety stock buffer
            target_stock = max(prod.min_stock * 2, int(round(daily_vel * 14)))
            suggested_qty = max(0, target_stock - prod.stock_qty)
        else:
            days_left = None
            suggested_qty = max(0, (prod.min_stock * 2) - prod.stock_qty) if prod.stock_qty <= prod.min_stock else 0

        if prod.stock_qty == 0 or (days_left is not None and days_left <= 3) or prod.stock_qty <= prod.min_stock:
            urgency = "CRITICAL"
        elif (days_left is not None and days_left <= 7) or prod.stock_qty <= int(prod.min_stock * 1.5):
            urgency = "WARNING"
        else:
            urgency = "HEALTHY"

        if urgency in ("CRITICAL", "WARNING") or suggested_qty > 0:
            restock_list.append(
                schemas.RestockRecommendation(
                    product_id=prod.id,
                    sku=prod.sku,
                    name=prod.name,
                    category=prod.category,
                    current_stock=prod.stock_qty,
                    daily_velocity=daily_vel,
                    days_until_stockout=days_left,
                    suggested_reorder_qty=suggested_qty,
                    urgency=urgency,
                )
            )

    urgency_rank = {"CRITICAL": 0, "WARNING": 1, "HEALTHY": 2}
    restock_list.sort(key=lambda x: (urgency_rank[x.urgency], x.days_until_stockout or 999))

    # 2. EXPIRY TRACKING & AUTO-MARKDOWN SUGGESTIONS
    expiry_alerts: list[schemas.ExpiryAlertItem] = []
    for prod in products:
        if prod.expiry_date and prod.stock_qty > 0:
            days_to_exp = (prod.expiry_date - today).days
            if days_to_exp <= 45:
                if days_to_exp <= 14:
                    suggested_md = Decimal("50.00")
                elif days_to_exp <= 29:
                    suggested_md = Decimal("35.00")
                else:
                    suggested_md = Decimal("20.00")

                expiry_alerts.append(
                    schemas.ExpiryAlertItem(
                        product_id=prod.id,
                        sku=prod.sku,
                        name=prod.name,
                        stock_qty=prod.stock_qty,
                        expiry_date=prod.expiry_date,
                        days_to_expiry=days_to_exp,
                        current_discount=prod.discount_percent,
                        suggested_markdown_percent=suggested_md,
                    )
                )
    expiry_alerts.sort(key=lambda x: x.days_to_expiry)

    # 3. MARKET BASKET ANALYSIS (APRIORI LIFT & CONFIDENCE)
    recent_sales = db.scalars(
        select(models.Sale)
        .options(selectinload(models.Sale.items))
        .where(models.Sale.shop_id == shop_id)
        .order_by(models.Sale.created_at.desc())
        .limit(500)
    ).all()

    total_baskets = len(recent_sales)
    item_counts: Counter[str] = Counter()
    pair_counts: Counter[tuple[str, str]] = Counter()

    for sale in recent_sales:
        unique_names = sorted({item.product_name for item in sale.items})
        for name in unique_names:
            item_counts[name] += 1
        for pair in combinations(unique_names, 2):
            pair_counts[pair] += 1

    basket_pairs: list[schemas.BasketPairRecommendation] = []
    if total_baskets >= 2:
        for (item_a, item_b), co_count in pair_counts.most_common(10):
            if co_count < 2:
                continue
            support_a = item_counts[item_a] / total_baskets
            support_b = item_counts[item_b] / total_baskets
            support_ab = co_count / total_baskets
            confidence = round((support_ab / support_a) * 100, 1)
            lift = round(support_ab / (support_a * support_b), 2)

            basket_pairs.append(
                schemas.BasketPairRecommendation(
                    item_a=item_a,
                    item_b=item_b,
                    co_occurrence_count=co_count,
                    confidence_percent=confidence,
                    lift_score=lift,
                )
            )

    return schemas.RetailInsightsResponse(
        restock_recommendations=restock_list[:15],
        expiry_alerts=expiry_alerts,
        market_basket_pairs=basket_pairs,
    )
