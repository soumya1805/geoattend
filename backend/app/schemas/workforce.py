from datetime import datetime, date
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict
from app.models.workforce import FieldVisitStatus, LeaveType, LeaveStatus


# --- Live Location Tracking ---

class LocationPingRequest(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    accuracy_meters: float = Field(15.0, ge=0.0, le=5000.0)
    speed_mps: Optional[float] = Field(None, ge=0.0, le=500.0)
    battery_level: Optional[float] = Field(None, ge=0.0, le=100.0)
    is_mock_location: bool = False
    recorded_at: Optional[datetime] = None


class EmployeeLocationHistoryResponse(BaseModel):
    id: int
    user_id: int
    latitude: float
    longitude: float
    accuracy_meters: float
    speed_mps: Optional[float] = None
    battery_level: Optional[float] = None
    is_mock_location: bool = False
    inside_location_id: Optional[int] = None
    inside_location_name: Optional[str] = None
    geofence_event: Optional[str] = None
    recorded_at: datetime
    server_received_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LiveEmployeePositionResponse(BaseModel):
    user_id: int
    user_name: str
    user_email: str
    department: Optional[str] = None
    latitude: float
    longitude: float
    accuracy_meters: float
    battery_level: Optional[float] = None
    is_mock_location: bool = False
    inside_location_id: Optional[int] = None
    inside_location_name: Optional[str] = None
    geofence_event: Optional[str] = None
    last_updated: datetime
    is_checked_in_today: bool = False


# --- Field Visits ---

class FieldVisitCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    client_name: str = Field(..., min_length=2, max_length=150)
    address: Optional[str] = Field(None, max_length=255)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    allowed_radius_meters: float = Field(150.0, ge=10.0, le=50000.0)
    assigned_user_id: int
    scheduled_date: date
    notes: Optional[str] = Field(None, max_length=2000)


class FieldVisitUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    client_name: Optional[str] = Field(None, min_length=2, max_length=150)
    address: Optional[str] = Field(None, max_length=255)
    latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    allowed_radius_meters: Optional[float] = Field(None, ge=10.0, le=50000.0)
    assigned_user_id: Optional[int] = None
    scheduled_date: Optional[date] = None
    status: Optional[FieldVisitStatus] = None
    notes: Optional[str] = Field(None, max_length=2000)


class FieldVisitResponse(BaseModel):
    id: int
    title: str
    client_name: str
    address: Optional[str] = None
    latitude: float
    longitude: float
    allowed_radius_meters: float
    assigned_user_id: int
    assigned_user_name: Optional[str] = None
    assigned_user_email: Optional[str] = None
    assigned_by_id: Optional[int] = None
    scheduled_date: date
    status: FieldVisitStatus
    checkin_id: Optional[int] = None
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    start_latitude: Optional[float] = None
    start_longitude: Optional[float] = None
    end_latitude: Optional[float] = None
    end_longitude: Optional[float] = None
    start_photo_url: Optional[str] = None
    completion_photo_url: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Leave Management ---

class LeaveRequestCreate(BaseModel):
    leave_type: LeaveType = LeaveType.CASUAL
    start_date: date
    end_date: date
    reason: str = Field(..., min_length=3, max_length=1000)


class LeaveRequestReview(BaseModel):
    status: LeaveStatus
    review_notes: Optional[str] = Field(None, max_length=1000)


class LeaveRequestResponse(BaseModel):
    id: int
    user_id: int
    user_name: Optional[str] = None
    user_email: Optional[str] = None
    department: Optional[str] = None
    leave_type: LeaveType
    start_date: date
    end_date: date
    reason: str
    status: LeaveStatus
    reviewed_by: Optional[int] = None
    review_notes: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Notifications & Audit Logs ---

class NotificationResponse(BaseModel):
    id: int
    recipient_user_id: Optional[int] = None
    target_role: Optional[str] = None
    category: str
    title: str
    message: str
    related_type: Optional[str] = None
    related_id: Optional[str] = None
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuditLogResponse(BaseModel):
    id: int
    actor_user_id: Optional[int] = None
    actor_name: Optional[str] = None
    actor_email: Optional[str] = None
    action: str
    target_type: str
    target_id: Optional[str] = None
    details: Optional[str] = None
    ip_address: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Face Biometric Enrollment Status ---

class FaceProfileStatusResponse(BaseModel):
    face_consent_given: bool
    face_consent_at: Optional[datetime] = None
    has_reference_photo: bool
    reference_photo_url: Optional[str] = None
    recent_verifications_count: int = 0
