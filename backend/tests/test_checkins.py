from datetime import datetime, timezone, timedelta
from io import BytesIO
from PIL import Image
import pytest
from app.models.user import User, UserRole
from app.models.location import Location, UserLocationAssignment
from app.models.checkin import Checkin, VerificationStatus
from app.core.security import hash_password, create_access_token


def create_test_image(format="JPEG", color="blue") -> bytes:
    """Helper to generate a valid image in-memory."""
    buf = BytesIO()
    img = Image.new("RGB", (100, 100), color=color)
    img.save(buf, format=format)
    return buf.getvalue()


@pytest.fixture
def auth_tokens(db_session):
    """Seed test admin and standard user, and return Bearer auth headers."""
    # Create test admin
    admin = User(
        name="Admin Test",
        email="admin_checkin@example.com",
        password_hash=hash_password("AdminPass123!"),
        role=UserRole.ADMIN,
        is_active=True,
    )
    # Create test user 1
    user1 = User(
        name="User One",
        email="user1_checkin@example.com",
        password_hash=hash_password("UserPass123!"),
        role=UserRole.USER,
        is_active=True,
    )
    # Create test user 2 (for IDOR tests)
    user2 = User(
        name="User Two",
        email="user2_checkin@example.com",
        password_hash=hash_password("UserPass123!"),
        role=UserRole.USER,
        is_active=True,
    )
    db_session.add_all([admin, user1, user2])
    db_session.commit()

    admin_token = create_access_token(admin.id, admin.role)
    user1_token = create_access_token(user1.id, user1.role)
    user2_token = create_access_token(user2.id, user2.role)

    return {
        "admin": {"user": admin, "headers": {"Authorization": f"Bearer {admin_token}"}},
        "user1": {"user": user1, "headers": {"Authorization": f"Bearer {user1_token}"}},
        "user2": {"user": user2, "headers": {"Authorization": f"Bearer {user2_token}"}},
    }


@pytest.fixture
def test_location(db_session, auth_tokens):
    """Seed an active location and assign user1 to it."""
    # Tech HQ: Lat 37.7749, Lon -122.4194, Radius 100m
    loc = Location(
        name="Tech HQ San Francisco",
        latitude=37.7749,
        longitude=-122.4194,
        allowed_radius_meters=100.0,
        is_active=True,
    )
    db_session.add(loc)
    db_session.commit()

    # Assign user1 to loc
    assignment = UserLocationAssignment(
        user_id=auth_tokens["user1"]["user"].id,
        location_id=loc.id,
    )
    db_session.add(assignment)
    db_session.commit()
    return loc


def test_checkin_validation_rejects_non_image(client, auth_tokens, test_location):
    """Submitting a text file or non-image payload must be rejected."""
    headers = auth_tokens["user1"]["headers"]
    now_iso = datetime.now(timezone.utc).isoformat()

    files = {
        "photo": ("malicious.txt", b"plain text is not an image", "text/plain")
    }
    data = {
        "location_id": str(test_location.id),
        "latitude": "37.7749",
        "longitude": "-122.4194",
        "accuracy_meters": "10.0",
        "captured_at": now_iso,
    }

    res = client.post("/checkins", headers=headers, data=data, files=files)
    assert res.status_code in (400, 415)


def test_checkin_unassigned_location_forbidden(client, auth_tokens, test_location):
    """User2 (not assigned to test_location) must be forbidden from checking in."""
    headers = auth_tokens["user2"]["headers"]
    now_iso = datetime.now(timezone.utc).isoformat()
    img_bytes = create_test_image()

    files = {"photo": ("selfie.jpg", img_bytes, "image/jpeg")}
    data = {
        "location_id": str(test_location.id),
        "latitude": "37.7749",
        "longitude": "-122.4194",
        "accuracy_meters": "10.0",
        "captured_at": now_iso,
    }

    res = client.post("/checkins", headers=headers, data=data, files=files)
    assert res.status_code == 403
    assert "not assigned" in res.json()["detail"].lower()


def test_checkin_success_auto_verified(client, auth_tokens, test_location):
    """User within geofence with high accuracy is automatically VERIFIED."""
    headers = auth_tokens["user1"]["headers"]
    now_iso = datetime.now(timezone.utc).isoformat()
    img_bytes = create_test_image()

    files = {"photo": ("selfie.jpg", img_bytes, "image/jpeg")}
    data = {
        "location_id": str(test_location.id),
        "latitude": "37.7749",
        "longitude": "-122.4194",
        "accuracy_meters": "8.5",
        "captured_at": now_iso,
    }

    res = client.post("/checkins", headers=headers, data=data, files=files)
    assert res.status_code == 201
    body = res.json()
    assert body["verification_status"] == "VERIFIED"
    assert body["location_name"] == test_location.name
    assert body["photo_url"] is not None
    assert "Auto-verified" in body["review_notes"]


def test_checkin_rejected_outside_geofence(client, auth_tokens, test_location):
    """User coordinates far outside permitted radius are marked REJECTED."""
    headers = auth_tokens["user1"]["headers"]
    now_iso = (datetime.now(timezone.utc) + timedelta(minutes=10)).isoformat()
    img_bytes = create_test_image()

    # Lat 37.7850 is ~1.1km north of 37.7749 (well beyond 100m)
    files = {"photo": ("selfie.jpg", img_bytes, "image/jpeg")}
    data = {
        "location_id": str(test_location.id),
        "latitude": "37.7850",
        "longitude": "-122.4194",
        "accuracy_meters": "5.0",
        "captured_at": now_iso,
    }

    res = client.post("/checkins", headers=headers, data=data, files=files)
    assert res.status_code == 201
    body = res.json()
    assert body["verification_status"] == "REJECTED"
    assert "Outside allowed radius" in body["review_notes"]


def test_checkin_pending_review_high_inaccuracy(client, auth_tokens, test_location):
    """User within geofence but with poor GPS accuracy (>100m) is flagged PENDING_REVIEW."""
    headers = auth_tokens["user1"]["headers"]
    now_iso = (datetime.now(timezone.utc) + timedelta(minutes=20)).isoformat()
    img_bytes = create_test_image()

    files = {"photo": ("selfie.jpg", img_bytes, "image/jpeg")}
    data = {
        "location_id": str(test_location.id),
        "latitude": "37.7749",
        "longitude": "-122.4194",
        "accuracy_meters": "180.0",  # exceeds 100m threshold
        "captured_at": now_iso,
    }

    res = client.post("/checkins", headers=headers, data=data, files=files)
    assert res.status_code == 201
    body = res.json()
    assert body["verification_status"] == "PENDING_REVIEW"
    assert "poor GPS accuracy" in body["review_notes"]


def test_checkin_duplicate_prevention_rate_limit(client, auth_tokens, test_location):
    """Submitting duplicate check-in within cooldown window triggers 429."""
    headers = auth_tokens["user1"]["headers"]
    now_iso = (datetime.now(timezone.utc) + timedelta(minutes=30)).isoformat()
    img_bytes = create_test_image()

    files = {"photo": ("selfie.jpg", img_bytes, "image/jpeg")}
    data = {
        "location_id": str(test_location.id),
        "latitude": "37.7749",
        "longitude": "-122.4194",
        "accuracy_meters": "10.0",
        "captured_at": now_iso,
    }

    # First checkin succeeds
    res1 = client.post("/checkins", headers=headers, data=data, files=files)
    assert res1.status_code == 201

    # Immediate second checkin within 60s cooldown is rejected
    files2 = {"photo": ("selfie2.jpg", img_bytes, "image/jpeg")}
    res2 = client.post("/checkins", headers=headers, data=data, files=files2)
    assert res2.status_code == 429
    assert "recently" in res2.json()["detail"].lower()


def test_checkin_idor_protection(client, auth_tokens, test_location):
    """User2 cannot view or download User1's checkin or photograph. Admin can."""
    # 1. User1 submits a checkin
    user1_headers = auth_tokens["user1"]["headers"]
    now_iso = (datetime.now(timezone.utc) + timedelta(minutes=40)).isoformat()
    img_bytes = create_test_image()

    files = {"photo": ("selfie.jpg", img_bytes, "image/jpeg")}
    data = {
        "location_id": str(test_location.id),
        "latitude": "37.7749",
        "longitude": "-122.4194",
        "accuracy_meters": "10.0",
        "captured_at": now_iso,
    }
    create_res = client.post("/checkins", headers=user1_headers, data=data, files=files)
    assert create_res.status_code == 201
    checkin_id = create_res.json()["id"]

    # 2. User2 attempts to access User1's checkin -> 403 Forbidden
    user2_headers = auth_tokens["user2"]["headers"]
    res_get = client.get(f"/checkins/{checkin_id}", headers=user2_headers)
    assert res_get.status_code == 403

    # 3. User2 attempts to download User1's photo -> 403 Forbidden
    res_photo = client.get(f"/checkins/{checkin_id}/photo", headers=user2_headers)
    assert res_photo.status_code == 403

    # 4. User1 can access their own checkin and photo -> 200 OK
    res_owner_get = client.get(f"/checkins/{checkin_id}", headers=user1_headers)
    assert res_owner_get.status_code == 200

    res_owner_photo = client.get(f"/checkins/{checkin_id}/photo", headers=user1_headers)
    assert res_owner_photo.status_code == 200
    assert res_owner_photo.headers["content-type"] == "image/jpeg"

    # 5. Admin can access User1's checkin and photo -> 200 OK
    admin_headers = auth_tokens["admin"]["headers"]
    res_admin_get = client.get(f"/checkins/{checkin_id}", headers=admin_headers)
    assert res_admin_get.status_code == 200

    res_admin_photo = client.get(f"/checkins/{checkin_id}/photo", headers=admin_headers)
    assert res_admin_photo.status_code == 200


def test_get_my_checkins(client, auth_tokens, test_location):
    """GET /checkins/me returns the authenticated user's history."""
    headers = auth_tokens["user1"]["headers"]
    now_iso = (datetime.now(timezone.utc) + timedelta(minutes=45)).isoformat()
    img_bytes = create_test_image()

    files = {"photo": ("selfie.jpg", img_bytes, "image/jpeg")}
    data = {
        "location_id": str(test_location.id),
        "latitude": "37.7749",
        "longitude": "-122.4194",
        "accuracy_meters": "10.0",
        "captured_at": now_iso,
    }
    client.post("/checkins", headers=headers, data=data, files=files)

    res = client.get("/checkins/me", headers=headers)
    assert res.status_code == 200
    body = res.json()
    assert "items" in body
    assert "total" in body
    assert body["total"] >= 1


def test_admin_review_checkin_and_report(client, auth_tokens, test_location):
    """Admin can list, review/approve checkins, and view aggregate reports."""
    user1_headers = auth_tokens["user1"]["headers"]
    admin_headers = auth_tokens["admin"]["headers"]
    now_iso = (datetime.now(timezone.utc) + timedelta(minutes=50)).isoformat()
    img_bytes = create_test_image()

    # User submits checkin
    files = {"photo": ("selfie.jpg", img_bytes, "image/jpeg")}
    data = {
        "location_id": str(test_location.id),
        "latitude": "37.7749",
        "longitude": "-122.4194",
        "accuracy_meters": "10.0",
        "captured_at": now_iso,
    }
    c_res = client.post("/checkins", headers=user1_headers, data=data, files=files)
    checkin_id = c_res.json()["id"]

    # Admin reviews checkin
    review_payload = {
        "verification_status": "VERIFIED",
        "review_notes": "Supervisor manually verified photo on site.",
    }
    patch_res = client.patch(
        f"/admin/checkins/{checkin_id}/review",
        headers=admin_headers,
        json=review_payload,
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["verification_status"] == "VERIFIED"
    assert "Supervisor manually verified" in patch_res.json()["review_notes"]

    # Admin checks aggregate report
    report_res = client.get("/admin/reports/attendance", headers=admin_headers)
    assert report_res.status_code == 200
    report = report_res.json()
    assert report["total_checkins"] >= 1
    assert report["verified_checkins"] >= 1
    assert report["unique_users_checked_in"] >= 1
