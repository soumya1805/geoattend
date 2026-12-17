from datetime import date, datetime, timedelta, timezone
from io import BytesIO
from PIL import Image, ImageDraw
from app.models.user import User, UserRole
from app.models.checkin import AttendanceRecord, AttendanceStatus, AttendanceMode
from app.core.security import hash_password, create_access_token
from app.config import settings


def _make_portrait_jpeg(seed_color=(120, 160, 200)) -> bytes:
    """Generate a synthetic textured portrait JPEG that passes Pillow & quality checks."""
    img = Image.new("RGB", (240, 320), (40, 50, 70))
    draw = ImageDraw.Draw(img)
    draw.ellipse([50, 40, 190, 220], fill=seed_color)
    draw.ellipse([85, 95, 105, 115], fill=(20, 20, 30))
    draw.ellipse([135, 95, 155, 115], fill=(20, 20, 30))
    draw.arc([90, 130, 150, 175], start=0, end=180, fill=(40, 20, 20), width=4)
    buf = BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def _create_admin_and_employee(db_session):
    admin = User(
        name="Ops Admin",
        email="opsadmin@geoattend.com",
        password_hash=hash_password("AdminPass123!"),
        role=UserRole.ADMIN,
        is_active=True,
    )
    emp = User(
        name="Field Emp",
        email="fieldemp@geoattend.com",
        password_hash=hash_password("EmpPass123!"),
        role=UserRole.USER,
        department="Engineering",
        shift_start_time="00:00",
        grace_period_minutes=0,
        is_active=True,
    )
    db_session.add_all([admin, emp])
    db_session.commit()
    db_session.refresh(admin)
    db_session.refresh(emp)
    return (
        admin,
        create_access_token(admin.id, admin.role.value),
        emp,
        create_access_token(emp.id, emp.role.value),
    )


def test_refresh_token_session_and_forgot_password(client, db_session, monkeypatch):
    monkeypatch.setattr(settings, "ALLOW_DEV_RESET_TOKEN_IN_RESPONSE", True)

    reg_res = client.post(
        "/auth/register",
        json={
            "name": "Session User",
            "email": "sessionuser@geoattend.com",
            "password": "Password123!",
            "confirm_password": "Password123!",
            "consent_privacy_policy": True,
            "device_name": "Pixel 8",
            "device_platform": "android",
        },
    )
    assert reg_res.status_code == 201
    data = reg_res.json()
    assert data["refresh_token"]
    assert data["session_id"]

    # Rotate refresh token
    ref_res = client.post("/auth/refresh", json={"refresh_token": data["refresh_token"]})
    assert ref_res.status_code == 200
    new_access = ref_res.json()["access_token"]
    assert ref_res.json()["refresh_token"] != data["refresh_token"]

    # List sessions
    sess_res = client.get("/auth/sessions", headers={"Authorization": f"Bearer {new_access}"})
    assert sess_res.status_code == 200
    assert len(sess_res.json()) >= 1

    # Forgot & Reset password flow
    fp_res = client.post("/auth/forgot-password", json={"email": "sessionuser@geoattend.com"})
    assert fp_res.status_code == 200
    reset_tok = fp_res.json()["reset_token"]

    rp_res = client.post(
        "/auth/reset-password",
        json={
            "token": reset_tok,
            "new_password": "NewPassword456!",
            "confirm_password": "NewPassword456!",
        },
    )
    assert rp_res.status_code == 200

    # Login with new password succeeds
    login_res = client.post(
        "/auth/login",
        json={"email": "sessionuser@geoattend.com", "password": "NewPassword456!"},
    )
    assert login_res.status_code == 200


def test_checkin_checkout_modes_mock_gps_and_face_verification(client, db_session):
    admin, admin_tok, emp, emp_tok = _create_admin_and_employee(db_session)

    # Admin creates office location
    loc_res = client.post(
        "/admin/locations",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={
            "name": "HQ Campus",
            "latitude": 28.6139,
            "longitude": 77.2090,
            "allowed_radius_meters": 150.0,
            "location_type": "OFFICE",
            "require_face_match": True,
        },
    )
    assert loc_res.status_code == 201
    loc_id = loc_res.json()["id"]

    # Assign employee
    assign_res = client.post(
        f"/admin/users/{emp.id}/locations/{loc_id}",
        headers={"Authorization": f"Bearer {admin_tok}"},
    )
    assert assign_res.status_code == 201

    # Enroll employee face reference with consent
    portrait = _make_portrait_jpeg()
    enroll_res = client.post(
        "/users/me/face-reference",
        headers={"Authorization": f"Bearer {emp_tok}"},
        data={"consent_given": "true"},
        files={"photo": ("ref.jpg", portrait, "image/jpeg")},
    )
    assert enroll_res.status_code == 201
    assert enroll_res.json()["has_reference_photo"] is True

    # Mock GPS check-in must be REJECTED
    now_iso = datetime.now(timezone.utc).isoformat()
    mock_res = client.post(
        "/checkins",
        headers={"Authorization": f"Bearer {emp_tok}"},
        data={
            "location_id": str(loc_id),
            "latitude": "28.6139",
            "longitude": "77.2090",
            "accuracy_meters": "12.0",
            "captured_at": now_iso,
            "attendance_mode": "OFFICE",
            "is_mock_location": "true",
        },
        files={"photo": ("selfie.jpg", portrait, "image/jpeg")},
    )
    assert mock_res.status_code == 201
    assert mock_res.json()["verification_status"] == "REJECTED"

    # Wait bypass via second location for valid check-in + check-out
    loc2_res = client.post(
        "/admin/locations",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={
            "name": "North Wing",
            "latitude": 28.6139,
            "longitude": 77.2090,
            "allowed_radius_meters": 150.0,
            "location_type": "OFFICE",
            "require_face_match": True,
        },
    )
    loc2_id = loc2_res.json()["id"]
    client.post(f"/admin/users/{emp.id}/locations/{loc2_id}", headers={"Authorization": f"Bearer {admin_tok}"})

    ok_res = client.post(
        "/checkins",
        headers={"Authorization": f"Bearer {emp_tok}"},
        data={
            "location_id": str(loc2_id),
            "latitude": "28.6139",
            "longitude": "77.2090",
            "accuracy_meters": "12.0",
            "captured_at": now_iso,
            "attendance_mode": "OFFICE",
            "is_mock_location": "false",
        },
        files={"photo": ("selfie.jpg", portrait, "image/jpeg")},
    )
    assert ok_res.status_code == 201
    c_data = ok_res.json()
    assert c_data["verification_status"] == "VERIFIED"
    assert c_data["face_verification"]["matched"] is True

    # Today status shows checked in
    st_res = client.get("/checkins/today/status", headers={"Authorization": f"Bearer {emp_tok}"})
    assert st_res.status_code == 200
    assert st_res.json()["is_checked_in"] is True
    assert st_res.json()["is_checked_out"] is False

    # Check out
    out_res = client.post(
        "/checkins/checkout",
        headers={"Authorization": f"Bearer {emp_tok}"},
        data={"latitude": "28.6139", "longitude": "77.2090", "accuracy_meters": "10.0"},
    )
    assert out_res.status_code == 201

    st_after = client.get("/checkins/today/status", headers={"Authorization": f"Bearer {emp_tok}"})
    assert st_after.json()["is_checked_out"] is True


def test_tracking_field_visits_leaves_and_analytics(client, db_session):
    admin, admin_tok, emp, emp_tok = _create_admin_and_employee(db_session)

    # Create location & assign
    loc_res = client.post(
        "/admin/locations",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"name": "Tech Hub", "latitude": 28.6139, "longitude": 77.2090, "allowed_radius_meters": 200.0},
    )
    loc_id = loc_res.json()["id"]
    client.post(f"/admin/users/{emp.id}/locations/{loc_id}", headers={"Authorization": f"Bearer {admin_tok}"})

    # Ping inside geofence -> ENTER event
    ping_res = client.post(
        "/tracking/ping",
        headers={"Authorization": f"Bearer {emp_tok}"},
        json={"latitude": 28.6139, "longitude": 77.2090, "accuracy_meters": 15.0, "battery_level": 88.0},
    )
    assert ping_res.status_code == 201
    assert ping_res.json()["geofence_event"] == "ENTER"

    # Admin live map sees employee
    live_res = client.get("/tracking/admin/live", headers={"Authorization": f"Bearer {admin_tok}"})
    assert live_res.status_code == 200
    assert len(live_res.json()) == 1

    # Field visit create -> start -> complete
    fv_res = client.post(
        "/field-visits/admin",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={
            "title": "Router Maintenance",
            "client_name": "Alpha Logistics",
            "latitude": 28.6139,
            "longitude": 77.2090,
            "allowed_radius_meters": 200.0,
            "assigned_user_id": emp.id,
            "scheduled_date": date.today().isoformat(),
        },
    )
    assert fv_res.status_code == 201
    visit_id = fv_res.json()["id"]

    portrait = _make_portrait_jpeg()
    start_res = client.post(
        f"/field-visits/{visit_id}/start",
        headers={"Authorization": f"Bearer {emp_tok}"},
        data={"latitude": "28.6139", "longitude": "77.2090", "accuracy_meters": "12.0"},
        files={"photo": ("visit.jpg", portrait, "image/jpeg")},
    )
    assert start_res.status_code == 200
    assert start_res.json()["status"] == "IN_PROGRESS"

    comp_res = client.post(
        f"/field-visits/{visit_id}/complete",
        headers={"Authorization": f"Bearer {emp_tok}"},
        data={"latitude": "28.6139", "longitude": "77.2090", "notes": "All checks passed"},
    )
    assert comp_res.status_code == 200
    assert comp_res.json()["status"] == "COMPLETED"

    # Leave request & approval
    lv_res = client.post(
        "/leaves",
        headers={"Authorization": f"Bearer {emp_tok}"},
        json={
            "leave_type": "CASUAL",
            "start_date": (date.today() + timedelta(days=5)).isoformat(),
            "end_date": (date.today() + timedelta(days=5)).isoformat(),
            "reason": "Family event",
        },
    )
    assert lv_res.status_code == 201
    leave_id = lv_res.json()["id"]

    rev_lv = client.patch(
        f"/leaves/admin/{leave_id}/review",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"status": "APPROVED", "review_notes": "Approved"},
    )
    assert rev_lv.status_code == 200
    assert rev_lv.json()["status"] == "APPROVED"

    # Analytics & Audit Logs
    ana_res = client.get("/admin/reports/analytics?days=7", headers={"Authorization": f"Bearer {admin_tok}"})
    assert ana_res.status_code == 200
    assert len(ana_res.json()["daily_trends"]) == 7

    audit_res = client.get("/admin/audit-logs", headers={"Authorization": f"Bearer {admin_tok}"})
    assert audit_res.status_code == 200
    assert len(audit_res.json()) > 0
