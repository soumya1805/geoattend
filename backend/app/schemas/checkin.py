from datetime import datetime, date
from typing import Optional, List
from pydantic import BaseModel, ConfigDict, Field
from app.models.checkin import VerificationStatus, AttendanceMode, AttendanceStatus


class CheckinBase(BaseModel):
    location_id: int
    latitude: float
    longitude: float
    accuracy_meters: float
    captured_at: datetime


class CheckoutResponse(BaseModel):
    id: int
    user_id: int
    checkin_id: int
    location_id: Optional[int] = None
    latitude: float
    longitude: float
    accuracy_meters: float
    is_mock_location: bool = False
    notes: Optional[str] = None
    captured_at: datetime
    server_received_at: datetime

    model_config = ConfigDict(from_attributes=True)


class FaceMatchSummary(BaseModel):
    similarity_score: float
    threshold: float
    confidence_level: str
    liveness_score: float
    liveness_passed: bool
    matched: bool
    method: str
    notes: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class CheckinResponse(BaseModel):
    id: int
    user_id: int
    location_id: int
    photo_key: str
    latitude: float
    longitude: float
    accuracy_meters: float
    distance_meters: Optional[float] = None
    attendance_mode: AttendanceMode = AttendanceMode.OFFICE
    is_mock_location: bool = False
    anomaly_flags: Optional[str] = None
    is_late: bool = False
    late_minutes: int = 0
    captured_at: datetime
    server_received_at: datetime
    verification_status: VerificationStatus
    review_notes: Optional[str] = None
    reviewed_by: Optional[int] = None
    reviewed_at: Optional[datetime] = None
    location_name: Optional[str] = None
    user_name: Optional[str] = None
    user_email: Optional[str] = None
    photo_url: Optional[str] = None
    checkout: Optional[CheckoutResponse] = None
    face_verification: Optional[FaceMatchSummary] = None

    model_config = ConfigDict(from_attributes=True)


class CheckinReviewRequest(BaseModel):
    verification_status: VerificationStatus
    review_notes: Optional[str] = Field(None, max_length=1000)


class CheckinListResponse(BaseModel):
    items: List[CheckinResponse]
    total: int
    limit: int
    offset: int


class AttendanceRecordResponse(BaseModel):
    id: int
    user_id: int
    work_date: date
    checkin_id: Optional[int] = None
    checkout_id: Optional[int] = None
    location_id: Optional[int] = None
    attendance_mode: AttendanceMode
    status: AttendanceStatus
    checkin_time: Optional[datetime] = None
    checkout_time: Optional[datetime] = None
    working_minutes: int = 0
    late_minutes: int = 0
    is_late: bool = False
    missing_checkout: bool = False
    user_name: Optional[str] = None
    user_email: Optional[str] = None
    department: Optional[str] = None
    location_name: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class TodayStatusResponse(BaseModel):
    work_date: date
    is_checked_in: bool
    is_checked_out: bool
    active_checkin: Optional[CheckinResponse] = None
    today_record: Optional[AttendanceRecordResponse] = None
    elapsed_working_minutes: int = 0
    has_missing_previous_checkout: bool = False
    missing_checkout_dates: List[date] = []


class AttendanceSummaryReport(BaseModel):
    total_checkins: int
    verified_checkins: int
    pending_review_checkins: int
    rejected_checkins: int
    unique_users_checked_in: int
    total_employees: int = 0
    present_today: int = 0
    absent_today: int = 0
    late_today: int = 0
    on_leave_today: int = 0
    missing_checkouts_count: int = 0


class DailyTrendPoint(BaseModel):
    date: str
    total: int
    verified: int
    late: int
    rejected: int


class DepartmentStat(BaseModel):
    department: str
    employees: int
    present_records: int
    late_records: int
    avg_working_minutes: float


class AnalyticsReportResponse(BaseModel):
    period_days: int
    monthly_attendance_percentage: float
    average_working_hours: float
    total_late_arrivals: int
    total_missing_checkouts: int
    daily_trends: List[DailyTrendPoint]
    department_stats: List[DepartmentStat]
