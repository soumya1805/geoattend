from datetime import datetime, timezone
import pytest
from sqlalchemy.exc import IntegrityError
from app.models.user import User, UserRole
from app.models.location import Location, UserLocationAssignment
from app.models.checkin import Checkin, VerificationStatus
from app.models.audit_log import AuditLog


def test_user_creation_and_defaults(db_session):
    user = User(
        name="Jane Developer",
        email="jane@example.com",
        password_hash="hashed_secret_123",
        role=UserRole.USER,
        is_active=True
    )
    db_session.add(user)
    db_session.commit()

    assert user.id is not None
    assert user.email == "jane@example.com"
    assert user.role == UserRole.USER
    assert user.is_active is True
    assert isinstance(user.created_at, datetime)


def test_unique_user_email(db_session):
    u1 = User(name="User 1", email="unique@example.com", password_hash="hash1")
    u2 = User(name="User 2", email="unique@example.com", password_hash="hash2")
    db_session.add(u1)
    db_session.commit()

    db_session.add(u2)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_location_and_user_assignment(db_session):
    user = User(name="Assigned User", email="assigned@example.com", password_hash="hash")
    loc = Location(
        name="Headquarters",
        latitude=37.7749,
        longitude=-122.4194,
        allowed_radius_meters=150.0,
        is_active=True
    )
    db_session.add_all([user, loc])
    db_session.commit()

    assignment = UserLocationAssignment(user_id=user.id, location_id=loc.id)
    db_session.add(assignment)
    db_session.commit()

    assert len(user.location_assignments) == 1
    assert user.location_assignments[0].location.name == "Headquarters"

    # Prevent duplicate assignment of the same user to the same location
    dup = UserLocationAssignment(user_id=user.id, location_id=loc.id)
    db_session.add(dup)
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_checkin_lifecycle_and_verification_status(db_session):
    admin = User(name="Admin User", email="admin@example.com", password_hash="hash", role=UserRole.ADMIN)
    user = User(name="Employee", email="emp@example.com", password_hash="hash", role=UserRole.USER)
    loc = Location(name="Branch A", latitude=40.7128, longitude=-74.0060, allowed_radius_meters=100.0)
    db_session.add_all([admin, user, loc])
    db_session.commit()

    now = datetime.now(timezone.utc)
    checkin = Checkin(
        user_id=user.id,
        location_id=loc.id,
        photo_key="uploads/user_1/checkin_2026.jpg",
        latitude=40.7127,
        longitude=-74.0059,
        accuracy_meters=12.5,
        captured_at=now,
        verification_status=VerificationStatus.PENDING_REVIEW
    )
    db_session.add(checkin)
    db_session.commit()

    assert checkin.id is not None
    assert checkin.verification_status == VerificationStatus.PENDING_REVIEW
    assert checkin.reviewed_by is None

    # Admin reviews and verifies check-in
    checkin.verification_status = VerificationStatus.VERIFIED
    checkin.reviewed_by = admin.id
    checkin.reviewed_at = datetime.now(timezone.utc)
    checkin.review_notes = "Face clearly visible inside perimeter"
    db_session.commit()

    assert checkin.verification_status == VerificationStatus.VERIFIED
    assert checkin.reviewer.email == "admin@example.com"


def test_audit_log_entry(db_session):
    admin = User(name="Auditor", email="audit@example.com", password_hash="hash", role=UserRole.ADMIN)
    db_session.add(admin)
    db_session.commit()

    audit = AuditLog(
        actor_user_id=admin.id,
        action="UPDATE_LOCATION_RADIUS",
        target_type="Location",
        target_id="1"
    )
    db_session.add(audit)
    db_session.commit()

    assert audit.id is not None
    assert audit.actor.email == "audit@example.com"
    assert audit.action == "UPDATE_LOCATION_RADIUS"
