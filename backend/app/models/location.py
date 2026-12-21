from datetime import datetime, timezone
import enum
from sqlalchemy import Column, Integer, String, Float, Boolean, Date, DateTime, ForeignKey, UniqueConstraint, Enum
from sqlalchemy.orm import relationship
from app.database import Base


class LocationType(str, enum.Enum):
    OFFICE = "OFFICE"
    FIELD = "FIELD"
    REMOTE = "REMOTE"


class Location(Base):
    __tablename__ = "locations"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(150), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    allowed_radius_meters = Column(Float, default=100.0, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    location_type = Column(Enum(LocationType, name="location_types", native_enum=False), default=LocationType.OFFICE, nullable=False)
    address = Column(String(255), nullable=True)
    require_selfie = Column(Boolean, default=True, nullable=False)
    require_face_match = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)

    # Relationships
    assignments = relationship("UserLocationAssignment", back_populates="location", cascade="all, delete-orphan")
    checkins = relationship("Checkin", back_populates="location")

    def __repr__(self):
        return f"<Location id={self.id} name='{self.name}' radius={self.allowed_radius_meters}m>"


class UserLocationAssignment(Base):
    __tablename__ = "user_location_assignments"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    location_id = Column(Integer, ForeignKey("locations.id", ondelete="CASCADE"), nullable=False, index=True)
    start_date = Column(Date, nullable=True)
    end_date = Column(Date, nullable=True)
    assigned_at = Column(DateTime, default=lambda: datetime.now(timezone.utc).replace(tzinfo=None), nullable=False)

    # Prevent duplicate assignments of the same user to the same location
    __table_args__ = (
        UniqueConstraint("user_id", "location_id", name="uq_user_location"),
    )

    # Relationships
    user = relationship("User", back_populates="location_assignments")
    location = relationship("Location", back_populates="assignments")

    def __repr__(self):
        return f"<UserLocationAssignment user_id={self.user_id} location_id={self.location_id}>"
