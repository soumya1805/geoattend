from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field, ConfigDict
from app.models.location import LocationType


class LocationBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=150, description="Name or label of location")
    latitude: float = Field(..., ge=-90.0, le=90.0, description="Latitude in decimal degrees (-90 to +90)")
    longitude: float = Field(..., ge=-180.0, le=180.0, description="Longitude in decimal degrees (-180 to +180)")
    allowed_radius_meters: float = Field(100.0, ge=5.0, le=50000.0, description="Geofence boundary radius in meters")
    is_active: bool = Field(True, description="Whether location is active for attendance")
    location_type: LocationType = Field(LocationType.OFFICE, description="Location category: OFFICE, FIELD, or REMOTE")
    address: Optional[str] = Field(None, max_length=255)
    require_selfie: bool = Field(True)
    require_face_match: bool = Field(False)


class LocationCreate(LocationBase):
    pass


class LocationUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=150)
    latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    allowed_radius_meters: Optional[float] = Field(None, ge=5.0, le=50000.0)
    is_active: Optional[bool] = None
    location_type: Optional[LocationType] = None
    address: Optional[str] = Field(None, max_length=255)
    require_selfie: Optional[bool] = None
    require_face_match: Optional[bool] = None


class LocationResponse(BaseModel):
    id: int
    name: str
    latitude: float
    longitude: float
    allowed_radius_meters: float
    is_active: bool
    location_type: LocationType = LocationType.OFFICE
    address: Optional[str] = None
    require_selfie: bool = True
    require_face_match: bool = False
    created_at: datetime
    assigned_users_count: Optional[int] = None

    model_config = ConfigDict(from_attributes=True)


class CoordinateCheckRequest(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0, description="User current latitude")
    longitude: float = Field(..., ge=-180.0, le=180.0, description="User current longitude")
    accuracy_meters: float = Field(10.0, ge=0.0, le=5000.0, description="GPS reported horizontal accuracy")
    is_mock_location: bool = Field(False, description="Client-reported Android mock GPS status")


class CoordinateCheckResponse(BaseModel):
    is_eligible: bool
    distance_meters: float
    allowed_radius_meters: float
    accuracy_meters: float
    is_accuracy_acceptable: bool
    anomaly_detected: bool = False
    message: str


class UserLocationAssignmentResponse(BaseModel):
    id: int
    user_id: int
    location_id: int
    assigned_at: datetime
    location: LocationResponse

    model_config = ConfigDict(from_attributes=True)
