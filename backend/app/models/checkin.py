from datetime import datetime, timezone
import enum
from sqlalchemy import Column, Integer, String, Float, Boolean, Date, DateTime, ForeignKey, Enum, Text
from sqlalchemy.orm import relationship
from app.database import Base


class VerificationStatus(str, enum.Enum):
    PENDING_REVIEW = "PENDING_REVIEW"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"


class AttendanceMode(str, enum.Enum):
    OFFICE = "OFFICE"
    FIELD = "FIELD"
    REMOTE = "REMOTE"


class AttendanceStatus(str, enum.Enum):
    PRESENT = "PRESENT"
    LATE = "LATE"
    HALF_DAY = "HALF_DAY"
    MISSING_CHECKOUT = "MISSING_CHECKOUT"
    PENDING_REVIEW = "PENDING_REVIEW"
    REJECTED = "REJECTED"
    ON_LEAVE = "ON_LEAVE"


class Checkin(Base):
    __tablename__ = "checkins"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False, index=True)
    photo_key = Column(String(500), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    accuracy_meters = Column(Float, nullable=False)
    distance_meters = Column(Float, nullable=True)
    attendance_mode = Column(
        Enum(AttendanceMode, name="attendance_modes", native_enum=False),
        default=AttendanceMode.OFFICE,
        nullable=False,
        index=True,
    )
    is_mock_location = Column(Boolean, default=False, nullable=False)
    anomaly_flags = Column(Text, nullable=True)
    is_late = Column(Boolean, default=False, nullable=False)
    late_minutes = Column(Integer, default=0, nullable=False)
    captured_at = Column(DateTime, nullable=False)
    server_received_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)
    verification_status = Column(
        Enum(VerificationStatus, name="verification_statuses", native_enum=False),
        default=VerificationStatus.PENDING_REVIEW,
        nullable=False,
        index=True,
    )
    review_notes = Column(Text, nullable=True)
    reviewed_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    reviewed_at = Column(DateTime, nullable=True)

    # Relationships
    user = relationship("User", foreign_keys=[user_id], back_populates="checkins")
    location = relationship("Location", back_populates="checkins")
    reviewer = relationship("User", foreign_keys=[reviewed_by], back_populates="reviewed_checkins")
    checkout = relationship("Checkout", back_populates="checkin", uselist=False, cascade="all, delete-orphan")
    face_verification = relationship("FaceVerificationRecord", back_populates="checkin", uselist=False, cascade="all, delete-orphan")

    def __repr__(self):
        return (
            f"<Checkin id={self.id} user_id={self.user_id} location_id={self.location_id} "
            f"status='{self.verification_status}'>"
        )


class Checkout(Base):
    __tablename__ = "checkouts"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    checkin_id = Column(Integer, ForeignKey("checkins.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="SET NULL"), nullable=True, index=True)
    photo_key = Column(String(500), nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    accuracy_meters = Column(Float, nullable=False)
    is_mock_location = Column(Boolean, default=False, nullable=False)
    notes = Column(Text, nullable=True)
    captured_at = Column(DateTime, nullable=False)
    server_received_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)

    user = relationship("User", foreign_keys=[user_id], back_populates="checkouts")
    checkin = relationship("Checkin", back_populates="checkout")
    location = relationship("Location")


class AttendanceRecord(Base):
    __tablename__ = "attendance_records"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    work_date = Column(Date, default=lambda: datetime.now(timezone.utc).date(), nullable=False, index=True)
    checkin_id = Column(Integer, ForeignKey("checkins.id", ondelete="SET NULL"), nullable=True, index=True)
    checkout_id = Column(Integer, ForeignKey("checkouts.id", ondelete="SET NULL"), nullable=True, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="SET NULL"), nullable=True, index=True)
    attendance_mode = Column(
        Enum(AttendanceMode, name="record_attendance_modes", native_enum=False),
        default=AttendanceMode.OFFICE,
        nullable=False,
    )
    status = Column(
        Enum(AttendanceStatus, name="attendance_statuses", native_enum=False),
        default=AttendanceStatus.PRESENT,
        nullable=False,
        index=True,
    )
    checkin_time = Column(DateTime, nullable=True)
    checkout_time = Column(DateTime, nullable=True)
    working_minutes = Column(Integer, default=0, nullable=False)
    late_minutes = Column(Integer, default=0, nullable=False)
    is_late = Column(Boolean, default=False, nullable=False)
    missing_checkout = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        nullable=False,
    )

    user = relationship("User", foreign_keys=[user_id], back_populates="attendance_records")
    checkin = relationship("Checkin")
    checkout = relationship("Checkout")
    location = relationship("Location")
