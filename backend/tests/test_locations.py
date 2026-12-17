import pytest
from app.core.security import hash_password, create_access_token
from app.models.user import User, UserRole
from app.models.location import Location, UserLocationAssignment
from app.services.geo import haversine_distance, validate_proximity


def test_haversine_distance_accuracy():
    # Known benchmark: London Eye (51.5033, -0.1195) to Big Ben (51.5007, -0.1246) is ~456m
    dist = haversine_distance(51.5033, -0.1195, 51.5007, -0.1246)
    assert 400 <= dist <= 500

    # Same location distance is 0
    zero_dist = haversine_distance(37.7749, -122.4194, 37.7749, -122.4194)
    assert zero_dist == 0.0


def test_admin_create_and_update_location(client, db_session):
    admin = User(name="Admin", email="admin_loc@geoattend.internal", password_hash=hash_password("Pass123!"), role=UserRole.ADMIN)
    employee = User(name="Worker", email="worker_loc@geoattend.internal", password_hash=hash_password("Pass123!"), role=UserRole.USER)
    db_session.add_all([admin, employee])
    db_session.commit()

    admin_token = create_access_token(subject=admin.id, role=admin.role.value)
    employee_token = create_access_token(subject=employee.id, role=employee.role.value)

    # Worker tries to create location -> 403 Forbidden
    create_payload = {
        "name": "Downtown HQ",
        "latitude": 40.7128,
        "longitude": -74.0060,
        "allowed_radius_meters": 120.0,
        "is_active": True
    }
    res_worker = client.post("/admin/locations", json=create_payload, headers={"Authorization": f"Bearer {employee_token}"})
    assert res_worker.status_code == 403

    # Admin creates location -> 201 Created
    res_admin = client.post("/admin/locations", json=create_payload, headers={"Authorization": f"Bearer {admin_token}"})
    assert res_admin.status_code == 201
    loc_data = res_admin.json()
    loc_id = loc_data["id"]
    assert loc_data["name"] == "Downtown HQ"
    assert loc_data["allowed_radius_meters"] == 120.0

    # Admin updates radius -> 200 OK
    res_patch = client.patch(f"/admin/locations/{loc_id}", json={"allowed_radius_meters": 180.0}, headers={"Authorization": f"Bearer {admin_token}"})
    assert res_patch.status_code == 200
    assert res_patch.json()["allowed_radius_meters"] == 180.0


def test_location_assignment_lifecycle(client, db_session):
    admin = User(name="Manager", email="manager@geoattend.internal", password_hash=hash_password("Pass123!"), role=UserRole.ADMIN)
    emp1 = User(name="Alice Tech", email="alice@geoattend.internal", password_hash=hash_password("Pass123!"), role=UserRole.USER)
    emp2 = User(name="Bob Designer", email="bob@geoattend.internal", password_hash=hash_password("Pass123!"), role=UserRole.USER)
    loc_hq = Location(name="HQ Campus", latitude=37.7833, longitude=-122.4167, allowed_radius_meters=150.0)
    loc_branch = Location(name="Subway Station Hub", latitude=37.7749, longitude=-122.4194, allowed_radius_meters=80.0)
    db_session.add_all([admin, emp1, emp2, loc_hq, loc_branch])
    db_session.commit()

    admin_token = create_access_token(subject=admin.id, role=admin.role.value)
    alice_token = create_access_token(subject=emp1.id, role=emp1.role.value)
    bob_token = create_access_token(subject=emp2.id, role=emp2.role.value)

    # Assign Alice to HQ
    assign_res = client.post(
        f"/admin/users/{emp1.id}/locations/{loc_hq.id}",
        headers={"Authorization": f"Bearer {admin_token}"}
    )
    assert assign_res.status_code == 201

    # Duplicate assignment fails -> 400
    dup_res = client.post(
        f"/admin/users/{emp1.id}/locations/{loc_hq.id}",
        headers={"Authorization": f"Bearer {admin_token}"}
    )
    assert dup_res.status_code == 400

    # Alice fetches her assigned locations: should see ONLY HQ
    alice_locs_res = client.get("/locations", headers={"Authorization": f"Bearer {alice_token}"})
    assert alice_locs_res.status_code == 200
    alice_locs = alice_locs_res.json()
    assert len(alice_locs) == 1
    assert alice_locs[0]["name"] == "HQ Campus"

    # Bob fetches his assigned locations: has 0 assignments
    bob_locs_res = client.get("/locations", headers={"Authorization": f"Bearer {bob_token}"})
    assert bob_locs_res.status_code == 200
    assert len(bob_locs_res.json()) == 0

    # Alice cannot view unassigned Subway Station Hub -> 403 Forbidden
    detail_res = client.get(f"/locations/{loc_branch.id}", headers={"Authorization": f"Bearer {alice_token}"})
    assert detail_res.status_code == 403

    # Alice can view assigned HQ Campus -> 200 OK
    detail_ok_res = client.get(f"/locations/{loc_hq.id}", headers={"Authorization": f"Bearer {alice_token}"})
    assert detail_ok_res.status_code == 200
    assert detail_ok_res.json()["name"] == "HQ Campus"


def test_geofence_proximity_checks(client, db_session):
    user = User(name="Field Worker", email="field@geoattend.internal", password_hash=hash_password("Pass123!"), role=UserRole.USER)
    # HQ at (37.7833, -122.4167), allowed radius = 100 meters
    hq = Location(name="City Office", latitude=37.7833, longitude=-122.4167, allowed_radius_meters=100.0)
    db_session.add_all([user, hq])
    db_session.commit()

    # Assign user
    db_session.add(UserLocationAssignment(user_id=user.id, location_id=hq.id))
    db_session.commit()

    token = create_access_token(subject=user.id, role=user.role.value)

    # 1. Inside perimeter with good accuracy (e.g. 20 meters away, accuracy 5m)
    res_inside = client.post(
        f"/locations/{hq.id}/check",
        json={"latitude": 37.7834, "longitude": -122.4167, "accuracy_meters": 5.0},
        headers={"Authorization": f"Bearer {token}"}
    )
    assert res_inside.status_code == 200
    data_inside = res_inside.json()
    assert data_inside["is_eligible"] is True
    assert data_inside["distance_meters"] <= 100.0
    assert data_inside["is_accuracy_acceptable"] is True

    # 2. Outside perimeter (approx 800 meters away)
    res_outside = client.post(
        f"/locations/{hq.id}/check",
        json={"latitude": 37.7900, "longitude": -122.4167, "accuracy_meters": 8.0},
        headers={"Authorization": f"Bearer {token}"}
    )
    assert res_outside.status_code == 200
    data_outside = res_outside.json()
    assert data_outside["is_eligible"] is False
    assert data_outside["distance_meters"] > 100.0
    assert "Outside permitted perimeter" in data_outside["message"]

    # 3. Inside perimeter but with terrible GPS accuracy (150m accuracy when threshold is 100m)
    res_bad_gps = client.post(
        f"/locations/{hq.id}/check",
        json={"latitude": 37.7833, "longitude": -122.4167, "accuracy_meters": 150.0},
        headers={"Authorization": f"Bearer {token}"}
    )
    assert res_bad_gps.status_code == 200
    data_bad_gps = res_bad_gps.json()
    assert data_bad_gps["is_eligible"] is False
    assert data_bad_gps["is_accuracy_acceptable"] is False
    assert "GPS accuracy" in data_bad_gps["message"]
