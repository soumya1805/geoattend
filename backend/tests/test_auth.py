import pytest
from app.core.security import hash_password, verify_password, create_access_token
from app.models.user import User, UserRole


def test_password_hashing_security():
    password = "SuperSecretPassword123!"
    hashed = hash_password(password)

    assert hashed != password
    assert verify_password(password, hashed) is True
    assert verify_password("WrongPassword123!", hashed) is False


def test_user_registration_success(client):
    payload = {
        "name": "Sarah Connor",
        "email": "sarah.connor@sky.net",
        "password": "ProtectJohn2026!",
        "confirm_password": "ProtectJohn2026!",
        "consent_privacy_policy": True
    }
    response = client.post("/auth/register", json=payload)
    assert response.status_code == 201
    data = response.json()

    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["name"] == "Sarah Connor"
    assert data["user"]["email"] == "sarah.connor@sky.net"
    assert data["user"]["role"] == "USER"
    assert data["user"]["is_active"] is True


def test_registration_rejects_duplicate_email(client):
    payload = {
        "name": "Sarah Connor",
        "email": "sarah.duplicate@sky.net",
        "password": "Password12345!",
        "confirm_password": "Password12345!",
        "consent_privacy_policy": True
    }
    # Initial registration
    res1 = client.post("/auth/register", json=payload)
    assert res1.status_code == 201

    # Second registration with identical email
    res2 = client.post("/auth/register", json=payload)
    assert res2.status_code == 400
    assert "already registered" in res2.json()["detail"]


def test_registration_rejects_mismatched_password(client):
    payload = {
        "name": "Mismatch User",
        "email": "mismatch@example.com",
        "password": "Password123!",
        "confirm_password": "DifferentPassword456!",
        "consent_privacy_policy": True
    }
    response = client.post("/auth/register", json=payload)
    assert response.status_code == 422


def test_registration_requires_consent(client):
    payload = {
        "name": "No Consent",
        "email": "noconsent@example.com",
        "password": "Password123!",
        "confirm_password": "Password123!",
        "consent_privacy_policy": False
    }
    response = client.post("/auth/register", json=payload)
    assert response.status_code == 422


def test_registration_cannot_elevate_to_admin(client):
    # Attempt to inject role="ADMIN" in registration payload
    payload = {
        "name": "Hacker User",
        "email": "hacker@example.com",
        "password": "HackerPassword123!",
        "confirm_password": "HackerPassword123!",
        "consent_privacy_policy": True,
        "role": "ADMIN"
    }
    response = client.post("/auth/register", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["user"]["role"] == "USER"  # Must remain USER


def test_login_success(client):
    # Register first
    client.post("/auth/register", json={
        "name": "Login Tester",
        "email": "login.tester@example.com",
        "password": "StrongPassword789!",
        "confirm_password": "StrongPassword789!",
        "consent_privacy_policy": True
    })

    # Login
    response = client.post("/auth/login", json={
        "email": "login.tester@example.com",
        "password": "StrongPassword789!"
    })
    assert response.status_code == 200
    data = response.json()
    assert "access_token" in data
    assert data["user"]["email"] == "login.tester@example.com"


def test_login_invalid_password(client):
    response = client.post("/auth/login", json={
        "email": "login.tester@example.com",
        "password": "WrongPassword999!"
    })
    assert response.status_code == 401
    assert "Invalid email or password" in response.json()["detail"]


def test_login_nonexistent_email(client):
    response = client.post("/auth/login", json={
        "email": "nonexistent@example.com",
        "password": "SomePassword123!"
    })
    assert response.status_code == 401


def test_login_deactivated_user(client, db_session):
    # Create deactivated user
    deactivated = User(
        name="Deactivated Employee",
        email="deactivated@example.com",
        password_hash=hash_password("Pass12345!"),
        role=UserRole.USER,
        is_active=False
    )
    db_session.add(deactivated)
    db_session.commit()

    response = client.post("/auth/login", json={
        "email": "deactivated@example.com",
        "password": "Pass12345!"
    })
    assert response.status_code == 403
    assert "deactivated" in response.json()["detail"]


def test_users_me_flow(client):
    # Register and get token
    reg_res = client.post("/auth/register", json={
        "name": "Me Endpoint User",
        "email": "me@example.com",
        "password": "PasswordMe123!",
        "confirm_password": "PasswordMe123!",
        "consent_privacy_policy": True
    })
    token = reg_res.json()["access_token"]

    # Access without token -> 401
    unauth_res = client.get("/users/me")
    assert unauth_res.status_code == 401

    # Access with token -> 200
    auth_res = client.get("/users/me", headers={"Authorization": f"Bearer {token}"})
    assert auth_res.status_code == 200
    assert auth_res.json()["email"] == "me@example.com"
    assert auth_res.json()["name"] == "Me Endpoint User"


def test_admin_endpoint_authorization(client, db_session):
    # Create an admin user directly
    admin = User(
        name="Chief Officer",
        email="chief@admin.internal",
        password_hash=hash_password("AdminSecurePass!"),
        role=UserRole.ADMIN,
        is_active=True
    )
    # Create normal employee
    employee = User(
        name="Normal Worker",
        email="worker@company.internal",
        password_hash=hash_password("WorkerPass123!"),
        role=UserRole.USER,
        is_active=True
    )
    db_session.add_all([admin, employee])
    db_session.commit()

    admin_token = create_access_token(subject=admin.id, role=admin.role.value)
    employee_token = create_access_token(subject=employee.id, role=employee.role.value)

    # Normal worker tries to access admin list_users -> 403 Forbidden
    worker_res = client.get("/admin/users", headers={"Authorization": f"Bearer {employee_token}"})
    assert worker_res.status_code == 403
    assert "Administrator access required" in worker_res.json()["detail"]

    # Admin accesses list_users -> 200 OK
    admin_res = client.get("/admin/users", headers={"Authorization": f"Bearer {admin_token}"})
    assert admin_res.status_code == 200
    users_list = admin_res.json()
    assert len(users_list) >= 2
    emails = [u["email"] for u in users_list]
    assert "chief@admin.internal" in emails
    assert "worker@company.internal" in emails
