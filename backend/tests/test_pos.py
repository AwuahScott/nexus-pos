import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.main import app
from app.database import Base, get_db
from app.config import settings

# Isolated in-memory SQLite test database
SQLALCHEMY_TEST_URL = "sqlite://"
engine = create_engine(
    SQLALCHEMY_TEST_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()

app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)

@pytest.fixture(autouse=True)
def reset_test_db():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)

def auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}

def test_super_admin_onboarding_and_tenant_isolation():
    # 1. Setup Super Admin
    res = client.post(
        "/api/v1/auth/setup-super-admin",
        json={
            "platform_key": settings.platform_admin_key,
            "full_name": "Vendor Admin",
            "username": "superadmin",
            "password": "password123",
        },
    )
    assert res.status_code == 201

    login_res = client.post("/api/v1/auth/login", data={"username": "superadmin", "password": "password123"})
    super_token = login_res.json()["access_token"]

    # 2. Onboard Shop A & Shop B
    org_a = client.post(
        "/api/v1/super/organizations",
        headers=auth_header(super_token),
        json={
            "business_name": "Shop A Ltd",
            "owner_full_name": "Owner A",
            "username": "ownera",
            "password": "password123",
            "max_shops": 1,
            "initial_days": 30,
        },
    )
    assert org_a.status_code == 201

    org_b = client.post(
        "/api/v1/super/organizations",
        headers=auth_header(super_token),
        json={
            "business_name": "Shop B Ltd",
            "owner_full_name": "Owner B",
            "username": "ownerb",
            "password": "password123",
            "max_shops": 1,
            "initial_days": 30,
        },
    )
    assert org_b.status_code == 201

    # 3. Owner A creates a branch; Owner B must NOT see it
    token_a = client.post("/api/v1/auth/login", data={"username": "ownera", "password": "password123"}).json()["access_token"]
    token_b = client.post("/api/v1/auth/login", data={"username": "ownerb", "password": "password123"}).json()["access_token"]

    shop_res = client.post(
        "/api/v1/shops",
        headers=auth_header(token_a),
        json={"name": "Sunyani Main", "location": "Sunyani"},
    )
    assert shop_res.status_code == 201

    # Branch limit check (max_shops = 1)
    second_shop = client.post(
        "/api/v1/shops",
        headers=auth_header(token_a),
        json={"name": "Techiman Branch", "location": "Techiman"},
    )
    assert second_shop.status_code == 403

    # Owner B sees 0 shops
    shops_b = client.get("/api/v1/shops", headers=auth_header(token_b)).json()["items"]

    assert len(shops_b) == 0

def test_atomic_checkout_and_insufficient_stock_rollback():
    client.post(
        "/api/v1/auth/setup-super-admin",
        json={"platform_key": settings.platform_admin_key, "full_name": "Vendor", "username": "super", "password": "password123"},
    )
    super_token = client.post("/api/v1/auth/login", data={"username": "super", "password": "password123"}).json()["access_token"]

    client.post(
        "/api/v1/super/organizations",
        headers=auth_header(super_token),
        json={"business_name": "Test Mart", "owner_full_name": "Kojo", "username": "kojo", "password": "password123"},
    )
    token = client.post("/api/v1/auth/login", data={"username": "kojo", "password": "password123"}).json()["access_token"]
    shop_id = client.post("/api/v1/shops", headers=auth_header(token), json={"name": "Branch 1", "location": "Odumase"}).json()["id"]

    prod = client.post(
        "/api/v1/products",
        headers=auth_header(token),
        json={"shop_id": shop_id, "sku": "SKU-100", "name": "Power Bank", "category": "Electronics", "price": "120.00", "stock_qty": 5},
    ).json()

    # Attempt to buy 6 when only 5 in stock -> must fail with 400 and keep stock at 5
    bad_sale = client.post(
        "/api/v1/sales",
        headers=auth_header(token),
        json={"shop_id": shop_id, "payment_method": "MTN MoMo", "items": [{"product_id": prod["id"], "quantity": 6}]},
    )
    assert bad_sale.status_code == 400

    # Valid sale of 2 units -> stock becomes 3 and total is 240.00
    good_sale = client.post(
        "/api/v1/sales",
        headers=auth_header(token),
        json={"shop_id": shop_id, "payment_method": "MTN MoMo", "items": [{"product_id": prod["id"], "quantity": 2}]},
    )
    assert good_sale.status_code == 201
    assert good_sale.json()["total_amount"] == "240.00"

    updated_prod = client.get(f"/api/v1/products?shop_id={shop_id}", headers=auth_header(token)).json()["items"][0]
    assert updated_prod["stock_qty"] == 3

def test_password_reset_and_subscription_lockout():
    client.post(
        "/api/v1/auth/setup-super-admin",
        json={"platform_key": settings.platform_admin_key, "full_name": "Vendor", "username": "super", "password": "password123"},
    )
    super_token = client.post("/api/v1/auth/login", data={"username": "super", "password": "password123"}).json()["access_token"]

    org = client.post(
        "/api/v1/super/organizations",
        headers=auth_header(super_token),
        json={"business_name": "Lock Test", "owner_full_name": "Ama", "username": "ama", "password": "oldpassword"},
    ).json()

    # Super Admin resets Ama's password
    reset_res = client.patch(
        f"/api/v1/super/organizations/{org['id']}/reset-owner-password",
        headers=auth_header(super_token),
        json={"new_password": "newpassword123"},
    )
    assert reset_res.status_code == 200

    # Ama logs in with new password
    ama_login = client.post("/api/v1/auth/login", data={"username": "ama", "password": "newpassword123"})
    assert ama_login.status_code == 200

    # Super Admin locks the organization -> Ama is blocked with 403 ACCOUNT_SUSPENDED
    client.patch(f"/api/v1/super/organizations/{org['id']}/toggle-active", headers=auth_header(super_token))
    blocked_login = client.post("/api/v1/auth/login", data={"username": "ama", "password": "newpassword123"})
    assert blocked_login.status_code == 403
    assert blocked_login.json()["detail"]["code"] == "ACCOUNT_SUSPENDED"
