from datetime import datetime, timezone
import enum
from sqlalchemy import Column, Integer, String, Boolean, DateTime, Enum, Text, ForeignKey
from sqlalchemy.orm import relationship
from app.database import Base


class UserRole(str, enum.Enum):
    USER = "USER"
    ADMIN = "ADMIN"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(Enum(UserRole, name="user_roles", native_enum=False), default=UserRole.USER, nullable=False)
    company_name = Column(String(160), nullable=True, index=True)
    plan_tier = Column(String(40), default="FREE", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    department = Column(String(100), nullable=True, index=True)
    phone = Column(String(30), nullable=True)
    shift_start_time = Column(String(5), default="09:00", nullable=False)
    shift_end_time = Column(String(5), default="18:00", nullable=False)
    grace_period_minutes = Column(Integer, default=15, nullable=False)
    allowed_attendance_modes = Column(String(60), default="OFFICE,FIELD,REMOTE", nullable=False)
    face_consent_given = Column(Boolean, default=False, nullable=False)
    face_consent_at = Column(DateTime, nullable=True)
    face_reference_photo_key = Column(String(500), nullable=True)
    face_embedding_json = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)
    updated_at = Column(
        DateTime,
        default=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        onupdate=lambda: datetime.now(timezone.utc).replace(tzinfo=None),
        nullable=True,
    )

    # Relationships
    location_assignments = relationship("UserLocationAssignment", back_populates="user", cascade="all, delete-orphan")
    checkins = relationship("Checkin", foreign_keys="Checkin.user_id", back_populates="user", cascade="all, delete-orphan")
    checkouts = relationship("Checkout", foreign_keys="Checkout.user_id", back_populates="user", cascade="all, delete-orphan")
    attendance_records = relationship("AttendanceRecord", foreign_keys="AttendanceRecord.user_id", back_populates="user", cascade="all, delete-orphan")
    reviewed_checkins = relationship("Checkin", foreign_keys="Checkin.reviewed_by", back_populates="reviewer")
    audit_logs = relationship("AuditLog", back_populates="actor")
    sessions = relationship("UserSession", back_populates="user", cascade="all, delete-orphan")
    location_history = relationship("EmployeeLocationHistory", back_populates="user", cascade="all, delete-orphan")
    field_visits = relationship("FieldVisit", foreign_keys="FieldVisit.assigned_user_id", back_populates="assigned_user", cascade="all, delete-orphan")
    leave_requests = relationship("LeaveRequest", foreign_keys="LeaveRequest.user_id", back_populates="user", cascade="all, delete-orphan")
    face_verifications = relationship("FaceVerificationRecord", back_populates="user", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<User id={self.id} email='{self.email}' role='{self.role}'>"


class UserSession(Base):
    __tablename__ = "user_sessions"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    refresh_token_hash = Column(String(128), unique=True, index=True, nullable=False)
    device_name = Column(String(120), nullable=True)
    device_platform = Column(String(40), nullable=True)
    ip_address = Column(String(64), nullable=True)
    user_agent = Column(String(255), nullable=True)
    is_revoked = Column(Boolean, default=False, nullable=False, index=True)
    last_active_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)
    expires_at = Column(DateTime, nullable=False, index=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)

    user = relationship("User", back_populates="sessions")


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(128), unique=True, index=True, nullable=False)
    expires_at = Column(DateTime, nullable=False)
    used_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)
