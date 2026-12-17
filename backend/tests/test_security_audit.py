import pytest
import time
from io import BytesIO
from datetime import datetime, timezone
import jwt
from PIL import Image

from app.config import settings
from app.models.user import User, UserRole
from app.models.location import Location, UserLocationAssignment
from app.models.audit_log import AuditLog
from app.core.security import hash_password, create_access_token
from app.core.rate_limit import login_rate_limiter, register_rate_limiter


def create_test_image(format="JPEG", color="green") -> bytes:
    buf = BytesIO()
    img = Image.new("RGB", (50, 50), color=color)
    img.save(buf, format=format)
    return buf.getvalue()


@pytest.fixture
def security_users(db_session):
    admin = User(
        name="Security Admin",
        email="sec_admin@example.com",
        password_hash=hash_password("SecAdminPass123!"),
        role=UserRole.ADMIN,
        is_active=True,
    )
    user = User(
        name="Normal Employee",
        email="employee@example.com",
        password_hash=hash_password("EmployeePass123!"),
        role=UserRole.USER,
        is_active=True,
    )
    deactivated = User(
        name="Deactivated Employee",
        email="deactivated@example.com",
        password_hash=hash_password("EmployeePass123!"),
        role=UserRole.USER,
        is_active=False,
    )
    db_session.add_all([admin, user, deactivated])
    db_session.commit()

    admin_token = create_access_token(admin.id, admin.role)
    user_token = create_access_token(user.id, user.role)
    deactivated_token = create_access_token(deactivated.id, deactivated.role)

    return {
        "admin": {"user": admin, "token": admin_token, "headers": {"Authorization": f"Bearer {admin_token}"}},
        "user": {"user": user, "token": user_token, "headers": {"Authorization": f"Bearer {user_token}"}},
        "deactivated": {"user": deactivated, "token": deactivated_token, "headers": {"Authorization": f"Bearer {deactivated_token}"}},
    }


def test_login_rate_limiting(client, security_users):
    """Exceeding max login attempts within sliding window returns HTTP 429."""
    for i in range(10):
        res = client.post(
            "/auth/login",
            json={"email": "employee@example.com", "password": "WrongPassword!"},
        )
        assert res.status_code == 401

    # 11th request must be rate limited with 429
    res_limited = client.post(
        "/auth/login",
        json={"email": "employee@example.com", "password": "WrongPassword!"},
    )
    assert res_limited.status_code == 429
    assert "Rate limit exceeded" in res_limited.json()["detail"]
    assert "Retry-After" in res_limited.headers


def test_sql_injection_resilience(client, security_users):
    """SQL injection payloads in login must not bypass authentication."""
    sqli_payloads = [
        "' OR '1'='1",
        "admin' --",
        "' UNION SELECT * FROM users --",
        '" OR ""="',
        "admin@example.com' OR '1'='1",
    ]
    for payload in sqli_payloads:
        res = client.post(
            "/auth/login",
            json={"email": payload, "password": "password"},
        )
        assert res.status_code in (401, 422)


def test_jwt_tampering_and_forgery_rejected(client, security_users):
    """Tampered tokens and tokens signed with forged keys must be rejected."""
    # 1. Invalid signature (signed with an attacker's key)
    fake_token = jwt.encode(
        {"sub": str(security_users["user"]["user"].id), "role": "ADMIN", "exp": time.time() + 3600},
        "attacker-secret-key-12345678901234567890",
        algorithm="HS256",
    )
    res = client.get("/users/me", headers={"Authorization": f"Bearer {fake_token}"})
    assert res.status_code == 401

    # 2. Expired token
    expired_token = jwt.encode(
        {"sub": str(security_users["user"]["user"].id), "role": "USER", "exp": time.time() - 3600},
        settings.SECRET_KEY,
        algorithm="HS256",
    )
    res_exp = client.get("/users/me", headers={"Authorization": f"Bearer {expired_token}"})
    assert res_exp.status_code == 401

    # 3. None algorithm attack (security bypass attempt)
    none_token = jwt.encode(
        {"sub": str(security_users["user"]["user"].id), "role": "ADMIN"},
        key="",
        algorithm="none",
    )
    res_none = client.get("/users/me", headers={"Authorization": f"Bearer {none_token}"})
    assert res_none.status_code == 401


def test_privilege_escalation_impossible(client, security_users):
    """Normal USER role cannot invoke any admin endpoints."""
    user_headers = security_users["user"]["headers"]

    endpoints = [
        ("GET", "/admin/users"),
        ("GET", "/admin/checkins"),
        ("GET", "/admin/reports/attendance"),
        ("POST", "/admin/locations"),
    ]

    for method, path in endpoints:
        if method == "GET":
            res = client.get(path, headers=user_headers)
        elif method == "POST":
            res = client.post(path, headers=user_headers, json={"name": "Illegal Location"})
        assert res.status_code == 403, f"Expected 403 for {method} {path}, got {res.status_code}"


def test_malicious_polyglot_upload_rejected(client, security_users, db_session):
    """Disguised non-image files must be rejected by Pillow image verification."""
    # Seed location and assign user
    loc = Location(name="HQ", latitude=0.0, longitude=0.0, allowed_radius_meters=100.0, is_active=True)
    db_session.add(loc)
    db_session.commit()
    assignment = UserLocationAssignment(user_id=security_users["user"]["user"].id, location_id=loc.id)
    db_session.add(assignment)
    db_session.commit()

    user_headers = security_users["user"]["headers"]
    now_iso = datetime.now(timezone.utc).isoformat()

    corrupted_non_image = b"RAW_DISGUISED_BINARY_AND_TEXT_DATA_NOT_VALID_PIXELS_IMAGE_12345"
    files = {"photo": ("avatar.jpg", corrupted_non_image, "image/jpeg")}
    data = {
        "location_id": str(loc.id),
        "latitude": "0.0",
        "longitude": "0.0",
        "accuracy_meters": "10.0",
        "captured_at": now_iso,
    }

    res = client.post("/checkins", headers=user_headers, data=data, files=files)
    assert res.status_code in (400, 415)
    assert "Invalid or corrupted image" in res.json()["detail"] or "Unsupported" in res.json()["detail"]


def test_oversized_file_upload_rejected(client, security_users, db_session):
    """Uploads exceeding MAX_UPLOAD_SIZE_BYTES are rejected with 413."""
    loc = Location(name="HQ", latitude=0.0, longitude=0.0, allowed_radius_meters=100.0, is_active=True)
    db_session.add(loc)
    db_session.commit()
    assignment = UserLocationAssignment(user_id=security_users["user"]["user"].id, location_id=loc.id)
    db_session.add(assignment)
    db_session.commit()

    user_headers = security_users["user"]["headers"]
    now_iso = datetime.now(timezone.utc).isoformat()

    # Create dummy bytes exceeding 10MB limit (e.g. 11MB)
    oversized_bytes = b"0" * (settings.MAX_UPLOAD_SIZE_BYTES + 1024)
    files = {"photo": ("large.jpg", oversized_bytes, "image/jpeg")}
    data = {
        "location_id": str(loc.id),
        "latitude": "0.0",
        "longitude": "0.0",
        "accuracy_meters": "10.0",
        "captured_at": now_iso,
    }

    res = client.post("/checkins", headers=user_headers, data=data, files=files)
    assert res.status_code == 413
    assert "exceeds maximum allowed size" in res.json()["detail"]


def test_deactivated_account_enforcement(client, security_users, db_session):
    """Deactivated accounts cannot obtain tokens, use existing tokens, or submit check-ins."""
    # 1. Login attempt fails
    res_login = client.post(
        "/auth/login",
        json={"email": "deactivated@example.com", "password": "EmployeePass123!"},
    )
    assert res_login.status_code == 403
    assert "deactivated" in res_login.json()["detail"].lower()

    # 2. Existing token rejected on protected routes
    res_me = client.get("/users/me", headers=security_users["deactivated"]["headers"])
    assert res_me.status_code == 403
    assert "deactivated" in res_me.json()["detail"].lower()


def test_audit_log_completeness(client, security_users, db_session):
    """Every administrative action records an audit log entry."""
    admin_headers = security_users["admin"]["headers"]

    # Action 1: Create a location
    res_loc = client.post(
        "/admin/locations",
        headers=admin_headers,
        json={"name": "Audit Test Branch", "latitude": 10.0, "longitude": 20.0, "allowed_radius_meters": 50.0},
    )
    assert res_loc.status_code == 201
    loc_id = res_loc.json()["id"]

    # Verify audit log entry was created
    audit1 = db_session.query(AuditLog).filter(
        AuditLog.action == "CREATE_LOCATION",
        AuditLog.target_id == str(loc_id),
    ).first()
    assert audit1 is not None
    assert audit1.actor_user_id == security_users["admin"]["user"].id

    # Action 2: Update location
    res_update = client.patch(
        f"/admin/locations/{loc_id}",
        headers=admin_headers,
        json={"allowed_radius_meters": 150.0},
    )
    assert res_update.status_code == 200

    audit2 = db_session.query(AuditLog).filter(
        AuditLog.action == "UPDATE_LOCATION",
        AuditLog.target_id == str(loc_id),
    ).first()
    assert audit2 is not None
