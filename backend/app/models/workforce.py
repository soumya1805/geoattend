from datetime import datetime, timezone
import enum
from sqlalchemy import Column, Integer, String, Float, Boolean, Date, DateTime, ForeignKey, Enum, Text
from sqlalchemy.orm import relationship
from app.database import Base


class FieldVisitStatus(str, enum.Enum):
    PENDING = "PENDING"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class LeaveType(str, enum.Enum):
    SICK = "SICK"
    CASUAL = "CASUAL"
    ANNUAL = "ANNUAL"
    UNPAID = "UNPAID"
    WORK_FROM_HOME = "WORK_FROM_HOME"


class LeaveStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class EmployeeLocationHistory(Base):
    __tablename__ = "employee_location_history"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    accuracy_meters = Column(Float, nullable=False)
    speed_mps = Column(Float, nullable=True)
    battery_level = Column(Float, nullable=True)
    is_mock_location = Column(Boolean, default=False, nullable=False)
    inside_location_id = Column(Integer, ForeignKey("locations.id", ondelete="SET NULL"), nullable=True, index=True)
    geofence_event = Column(String(20), nullable=True, index=True)  # ENTER, EXIT, INSIDE, OUTSIDE
    recorded_at = Column(DateTime, nullable=False)
    server_received_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False, index=True)

    user = relationship("User", back_populates="location_history")
    inside_location = relationship("Location")


class FieldVisit(Base):
    __tablename__ = "field_visits"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String(200), nullable=False)
    client_name = Column(String(150), nullable=False)
    address = Column(String(255), nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    allowed_radius_meters = Column(Float, default=150.0, nullable=False)
    assigned_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    assigned_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    scheduled_date = Column(Date, nullable=False, index=True)
    status = Column(
        Enum(FieldVisitStatus, name="field_visit_statuses", native_enum=False),
        default=FieldVisitStatus.PENDING,
        nullable=False,
        index=True,
    )
    checkin_id = Column(Integer, ForeignKey("checkins.id", ondelete="SET NULL"), nullable=True)
    started_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)
    start_latitude = Column(Float, nullable=True)
    start_longitude = Column(Float, nullable=True)
    end_latitude = Column(Float, nullable=True)
    end_longitude = Column(Float, nullable=True)
    start_photo_key = Column(String(500), nullable=True)
    completion_photo_key = Column(String(500), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        nullable=False,
    )

    assigned_user = relationship("User", foreign_keys=[assigned_user_id], back_populates="field_visits")
    assigned_by = relationship("User", foreign_keys=[assigned_by_id])
    checkin = relationship("Checkin")


class FaceVerificationRecord(Base):
    __tablename__ = "face_verification_records"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    checkin_id = Column(Integer, ForeignKey("checkins.id", ondelete="CASCADE"), unique=True, nullable=True, index=True)
    similarity_score = Column(Float, nullable=False)
    threshold = Column(Float, nullable=False)
    confidence_level = Column(String(30), nullable=False)  # HIGH, MEDIUM, LOW, NO_REFERENCE
    liveness_score = Column(Float, default=0.0, nullable=False)
    liveness_passed = Column(Boolean, default=False, nullable=False)
    matched = Column(Boolean, default=False, nullable=False)
    method = Column(String(80), nullable=False)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False, index=True)

    user = relationship("User", back_populates="face_verifications")
    checkin = relationship("Checkin", back_populates="face_verification")


class LeaveRequest(Base):
    __tablename__ = "leave_requests"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    leave_type = Column(Enum(LeaveType, name="leave_types", native_enum=False), default=LeaveType.CASUAL, nullable=False)
    start_date = Column(Date, nullable=False, index=True)
    end_date = Column(Date, nullable=False, index=True)
    reason = Column(Text, nullable=False)
    status = Column(
        Enum(LeaveStatus, name="leave_statuses", native_enum=False),
        default=LeaveStatus.PENDING,
        nullable=False,
        index=True,
    )
    reviewed_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    review_notes = Column(Text, nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)

    user = relationship("User", foreign_keys=[user_id], back_populates="leave_requests")
    reviewer = relationship("User", foreign_keys=[reviewed_by])


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    recipient_user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True)
    target_role = Column(String(20), nullable=True, index=True)
    category = Column(String(40), default="SYSTEM", nullable=False, index=True)
    title = Column(String(200), nullable=False)
    message = Column(Text, nullable=False)
    related_type = Column(String(50), nullable=True)
    related_id = Column(String(100), nullable=True)
    is_read = Column(Boolean, default=False, nullable=False, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False, index=True)

    recipient = relationship("User", foreign_keys=[recipient_user_id])
