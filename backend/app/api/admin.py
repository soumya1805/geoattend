from datetime import datetime, timedelta, timezone, date
from typing import List, Optional, Dict
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import get_db
from app.api.deps import get_current_active_admin
from app.core.security import hash_password
from app.models.user import User, UserRole, UserSession
from app.models.location import Location, UserLocationAssignment
from app.models.checkin import (
    Checkin,
    Checkout,
    AttendanceRecord,
    VerificationStatus,
    AttendanceStatus,
)
from app.models.workforce import LeaveRequest, LeaveStatus
from app.models.audit_log import AuditLog
from app.schemas.user import UserResponse, AdminUserCreateRequest, AdminUserUpdateRequest
from app.schemas.location import (
    LocationCreate,
    LocationUpdate,
    LocationResponse,
    UserLocationAssignmentResponse,
)
from app.schemas.checkin import (
    CheckinResponse,
    CheckoutResponse,
    FaceMatchSummary,
    CheckinReviewRequest,
    CheckinListResponse,
    AttendanceRecordResponse,
    AttendanceSummaryReport,
    AnalyticsReportResponse,
    DailyTrendPoint,
    DepartmentStat,
)
from app.schemas.workforce import AuditLogResponse
from app.services.realtime import ws_manager, create_notification

router = APIRouter(prefix="/admin", tags=["Administration"])


# --- User Management ---

@router.get(
    "/users",
    response_model=List[UserResponse],
    status_code=status.HTTP_200_OK,
    summary="List all users (Admin only)",
)
def list_users(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    department: Optional[str] = None,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    query = db.query(User)
    if department:
        query = query.filter(User.department == department)
    users = query.order_by(User.id.asc()).offset(skip).limit(limit).all()
    return [UserResponse.model_validate(u) for u in users]


@router.post(
    "/users",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an employee or admin account (Admin only)",
)
def create_user_by_admin(
    payload: AdminUserCreateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    normalized_email = payload.email.lower().strip()
    if db.query(User).filter(User.email == normalized_email).first():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email already exists.",
        )

    new_user = User(
        name=payload.name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=payload.is_active,
        department=payload.department.strip() if payload.department else None,
        phone=payload.phone.strip() if payload.phone else None,
        shift_start_time=payload.shift_start_time,
        shift_end_time=payload.shift_end_time,
        grace_period_minutes=payload.grace_period_minutes,
        allowed_attendance_modes=payload.allowed_attendance_modes,
    )
    db.add(new_user)
    db.flush()

    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="ADMIN_CREATED_USER",
            target_type="User",
            target_id=str(new_user.id),
            details=f"email={new_user.email}; role={new_user.role.value}",
        )
    )
    db.commit()
    db.refresh(new_user)
    return UserResponse.model_validate(new_user)


@router.patch(
    "/users/{user_id}",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Edit employee details, department, role, shift, or active state (Admin only)",
)
def update_user_by_admin(
    user_id: int,
    payload: AdminUserUpdateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    update_data = payload.model_dump(exclude_unset=True)
    if "reset_password" in update_data:
        new_pwd = update_data.pop("reset_password")
        if new_pwd:
            target.password_hash = hash_password(new_pwd)
            db.query(UserSession).filter(UserSession.user_id == target.id).update({"is_revoked": True})

    for field, val in update_data.items():
        if isinstance(val, str) and field in ("name", "department", "phone"):
            setattr(target, field, val.strip() or None if field != "name" else val.strip())
        else:
            setattr(target, field, val)

    if payload.is_active is False:
        db.query(UserSession).filter(UserSession.user_id == target.id).update({"is_revoked": True})

    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="ADMIN_UPDATED_USER",
            target_type="User",
            target_id=str(target.id),
            details=",".join(update_data.keys()),
        )
    )
    db.commit()
    db.refresh(target)
    return UserResponse.model_validate(target)


# --- Location Management ---

@router.post(
    "/locations",
    response_model=LocationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new attendance location (Admin only)",
)
def create_location(
    payload: LocationCreate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    location = Location(
        name=payload.name.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        allowed_radius_meters=payload.allowed_radius_meters,
        is_active=payload.is_active,
        location_type=payload.location_type,
        address=payload.address.strip() if payload.address else None,
        require_selfie=payload.require_selfie,
        require_face_match=payload.require_face_match,
    )
    db.add(location)
    db.flush()

    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="CREATE_LOCATION",
            target_type="Location",
            target_id=str(location.id),
        )
    )
    db.commit()
    db.refresh(location)
    resp = LocationResponse.model_validate(location)
    resp.assigned_users_count = 0
    return resp


@router.patch(
    "/locations/{location_id}",
    response_model=LocationResponse,
    status_code=status.HTTP_200_OK,
    summary="Update location configuration (Admin only)",
)
def update_location(
    location_id: int,
    payload: LocationUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    location = db.query(Location).filter(Location.id == location_id).first()
    if not location:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Location not found",
        )

    update_data = payload.model_dump(exclude_unset=True)
    for field, val in update_data.items():
        if field in ("name", "address") and val is not None:
            setattr(location, field, val.strip())
        else:
            setattr(location, field, val)

    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="UPDATE_LOCATION",
            target_type="Location",
            target_id=str(location.id),
        )
    )
    db.commit()
    db.refresh(location)
    count = (
        db.query(func.count(UserLocationAssignment.id))
        .filter(UserLocationAssignment.location_id == location.id)
        .scalar()
        or 0
    )
    resp = LocationResponse.model_validate(location)
    resp.assigned_users_count = count
    return resp


@router.get(
    "/locations",
    response_model=List[LocationResponse],
    status_code=status.HTTP_200_OK,
    summary="List all locations with employee counts (Admin only)",
)
def list_admin_locations(
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    locations = db.query(Location).offset(skip).limit(limit).all()
    results = []
    for loc in locations:
        count = (
            db.query(func.count(UserLocationAssignment.id))
            .filter(UserLocationAssignment.location_id == loc.id)
            .scalar()
            or 0
        )
        loc_resp = LocationResponse.model_validate(loc)
        loc_resp.assigned_users_count = count
        results.append(loc_resp)
    return results


@router.get(
    "/locations/{location_id}/users",
    response_model=List[UserResponse],
    summary="List employees assigned to a specific location (Admin only)",
)
def list_users_for_location(
    location_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    loc = db.query(Location).filter(Location.id == location_id).first()
    if not loc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Location not found.")

    users = (
        db.query(User)
        .join(UserLocationAssignment, User.id == UserLocationAssignment.user_id)
        .filter(UserLocationAssignment.location_id == location_id)
        .all()
    )
    return [UserResponse.model_validate(u) for u in users]


# --- Location Assignment Management ---

@router.post(
    "/users/{user_id}/locations/{location_id}",
    response_model=UserLocationAssignmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Assign an employee to a location (Admin only)",
)
def assign_user_to_location(
    user_id: int,
    location_id: int,
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target user not found")

    target_location = db.query(Location).filter(Location.id == location_id).first()
    if not target_location:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target location not found")

    if start_date and end_date and end_date < start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="end_date cannot be earlier than start_date.",
        )

    existing = (
        db.query(UserLocationAssignment)
        .filter(
            UserLocationAssignment.user_id == user_id,
            UserLocationAssignment.location_id == location_id,
        )
        .first()
    )
    if existing:
        if existing.start_date == start_date and existing.end_date == end_date:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"User {target_user.name} is already assigned to {target_location.name}.",
            )
        existing.start_date = start_date
        existing.end_date = end_date
        db.commit()
        db.refresh(existing)
        return UserLocationAssignmentResponse(
            id=existing.id,
            user_id=existing.user_id,
            location_id=existing.location_id,
            assigned_at=existing.assigned_at,
            location=LocationResponse.model_validate(target_location),
        )

    assignment = UserLocationAssignment(
        user_id=user_id,
        location_id=location_id,
        start_date=start_date,
        end_date=end_date,
    )
    db.add(assignment)
    db.flush()

    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="ASSIGN_USER_LOCATION",
            target_type="UserLocationAssignment",
            target_id=str(assignment.id),
            details=f"user_id={user_id}; location_id={location_id}",
        )
    )
    db.commit()
    db.refresh(assignment)

    create_notification(
        db,
        title="New Work Location Assigned",
        message=f"You have been assigned to '{target_location.name}' ({target_location.location_type.value}).",
        category="ATTENDANCE",
        recipient_user_id=target_user.id,
        target_role=None,
        related_type="Location",
        related_id=str(target_location.id),
    )

    return UserLocationAssignmentResponse(
        id=assignment.id,
        user_id=assignment.user_id,
        location_id=assignment.location_id,
        assigned_at=assignment.assigned_at,
        location=LocationResponse.model_validate(target_location),
    )


@router.delete(
    "/users/{user_id}/locations/{location_id}",
    status_code=status.HTTP_200_OK,
    summary="Remove an employee assignment from a location (Admin only)",
)
def remove_user_from_location(
    user_id: int,
    location_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    assignment = (
        db.query(UserLocationAssignment)
        .filter(
            UserLocationAssignment.user_id == user_id,
            UserLocationAssignment.location_id == location_id,
        )
        .first()
    )
    if not assignment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assignment not found")

    assignment_id = assignment.id
    db.delete(assignment)

    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="REMOVE_USER_LOCATION",
            target_type="UserLocationAssignment",
            target_id=str(assignment_id),
        )
    )
    db.commit()

    return {"message": "Assignment successfully removed", "assignment_id": assignment_id}


@router.get(
    "/users/{user_id}/locations",
    response_model=List[LocationResponse],
    status_code=status.HTTP_200_OK,
    summary="List locations assigned to a specific user (Admin only)",
)
def get_locations_for_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    target_user = db.query(User).filter(User.id == user_id).first()
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    locations = (
        db.query(Location)
        .join(UserLocationAssignment, Location.id == UserLocationAssignment.location_id)
        .filter(UserLocationAssignment.user_id == user_id)
        .all()
    )
    return [LocationResponse.model_validate(loc) for loc in locations]


# --- Attendance & Check-in Management ---

def _format_admin_checkin(checkin: Checkin) -> CheckinResponse:
    checkout_obj = CheckoutResponse.model_validate(checkin.checkout) if checkin.checkout else None
    face_obj = FaceMatchSummary.model_validate(checkin.face_verification) if checkin.face_verification else None
    return CheckinResponse(
        id=checkin.id,
        user_id=checkin.user_id,
        location_id=checkin.location_id,
        photo_key=checkin.photo_key,
        latitude=checkin.latitude,
        longitude=checkin.longitude,
        accuracy_meters=checkin.accuracy_meters,
        distance_meters=checkin.distance_meters,
        attendance_mode=checkin.attendance_mode,
        is_mock_location=checkin.is_mock_location,
        anomaly_flags=checkin.anomaly_flags,
        is_late=checkin.is_late,
        late_minutes=checkin.late_minutes,
        captured_at=checkin.captured_at,
        server_received_at=checkin.server_received_at,
        verification_status=checkin.verification_status,
        review_notes=checkin.review_notes,
        reviewed_by=checkin.reviewed_by,
        reviewed_at=checkin.reviewed_at,
        location_name=checkin.location.name if checkin.location else None,
        user_name=checkin.user.name if checkin.user else None,
        user_email=checkin.user.email if checkin.user else None,
        photo_url=f"/checkins/{checkin.id}/photo",
        checkout=checkout_obj,
        face_verification=face_obj,
    )


@router.get(
    "/checkins",
    response_model=CheckinListResponse,
    status_code=status.HTTP_200_OK,
    summary="List and filter all attendance check-ins (Admin only)",
)
def list_admin_checkins(
    user_id: Optional[int] = None,
    location_id: Optional[int] = None,
    verification_status: Optional[VerificationStatus] = None,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    query = db.query(Checkin)

    if user_id is not None:
        query = query.filter(Checkin.user_id == user_id)
    if location_id is not None:
        query = query.filter(Checkin.location_id == location_id)
    if verification_status is not None:
        query = query.filter(Checkin.verification_status == verification_status)
    if start_date is not None:
        query = query.filter(Checkin.server_received_at >= start_date)
    if end_date is not None:
        query = query.filter(Checkin.server_received_at <= end_date)

    total = query.count()
    items = query.order_by(Checkin.server_received_at.desc()).offset(skip).limit(limit).all()

    return CheckinListResponse(
        items=[_format_admin_checkin(c) for c in items],
        total=total,
        limit=limit,
        offset=skip,
    )


@router.patch(
    "/checkins/{checkin_id}/review",
    response_model=CheckinResponse,
    status_code=status.HTTP_200_OK,
    summary="Review, approve, or reject an attendance submission (Admin only)",
)
def review_checkin(
    checkin_id: int,
    payload: CheckinReviewRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    checkin = db.query(Checkin).filter(Checkin.id == checkin_id).first()
    if not checkin:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Check-in record not found")

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    checkin.verification_status = payload.verification_status
    if payload.review_notes:
        checkin.review_notes = payload.review_notes
    checkin.reviewed_by = admin.id
    checkin.reviewed_at = now

    # Sync consolidated AttendanceRecord
    rec = db.query(AttendanceRecord).filter(AttendanceRecord.checkin_id == checkin.id).first()
    if rec:
        if payload.verification_status == VerificationStatus.VERIFIED:
            rec.status = AttendanceStatus.LATE if checkin.is_late else AttendanceStatus.PRESENT
        elif payload.verification_status == VerificationStatus.REJECTED:
            rec.status = AttendanceStatus.REJECTED
            rec.missing_checkout = False
        else:
            rec.status = AttendanceStatus.PENDING_REVIEW

    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="REVIEW_CHECKIN",
            target_type="checkin",
            target_id=str(checkin.id),
            details=f"status={payload.verification_status.value}",
            created_at=now,
        )
    )
    db.commit()
    db.refresh(checkin)

    create_notification(
        db,
        title=f"Check-in {payload.verification_status.value.replace('_', ' ').title()}",
        message=f"Your attendance submission #{checkin.id} was marked {payload.verification_status.value}.",
        category="ATTENDANCE",
        recipient_user_id=checkin.user_id,
        target_role=None,
        related_type="Checkin",
        related_id=str(checkin.id),
    )

    ws_manager.dispatch_async(
        ws_manager.send_to_user(
            checkin.user_id,
            "checkin_reviewed",
            {"checkin_id": checkin.id, "verification_status": payload.verification_status.value},
        )
    )

    return _format_admin_checkin(checkin)


@router.get(
    "/records",
    response_model=List[AttendanceRecordResponse],
    summary="List daily attendance records with working hours and late/missing flags (Admin only)",
)
def list_attendance_records(
    user_id: Optional[int] = None,
    location_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    query = db.query(AttendanceRecord)
    if user_id is not None:
        query = query.filter(AttendanceRecord.user_id == user_id)
    if location_id is not None:
        query = query.filter(AttendanceRecord.location_id == location_id)
    if start_date is not None:
        query = query.filter(AttendanceRecord.work_date >= start_date)
    if end_date is not None:
        query = query.filter(AttendanceRecord.work_date <= end_date)

    rows = query.order_by(AttendanceRecord.work_date.desc(), AttendanceRecord.id.desc()).limit(limit).all()
    return [
        AttendanceRecordResponse(
            id=r.id,
            user_id=r.user_id,
            work_date=r.work_date,
            checkin_id=r.checkin_id,
            checkout_id=r.checkout_id,
            location_id=r.location_id,
            attendance_mode=r.attendance_mode,
            status=r.status,
            checkin_time=r.checkin_time,
            checkout_time=r.checkout_time,
            working_minutes=r.working_minutes,
            late_minutes=r.late_minutes,
            is_late=r.is_late,
            missing_checkout=r.missing_checkout,
            user_name=r.user.name if r.user else None,
            user_email=r.user.email if r.user else None,
            department=r.user.department if r.user else None,
            location_name=r.location.name if r.location else None,
        )
        for r in rows
    ]


@router.get(
    "/reports/attendance",
    response_model=AttendanceSummaryReport,
    status_code=status.HTTP_200_OK,
    summary="Get aggregated attendance and workforce presence statistics (Admin only)",
)
def get_attendance_report(
    location_id: Optional[int] = None,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    query = db.query(Checkin)
    if location_id is not None:
        query = query.filter(Checkin.location_id == location_id)

    total = query.count()
    verified = query.filter(Checkin.verification_status == VerificationStatus.VERIFIED).count()
    pending = query.filter(Checkin.verification_status == VerificationStatus.PENDING_REVIEW).count()
    rejected = query.filter(Checkin.verification_status == VerificationStatus.REJECTED).count()
    unique_users = query.with_entities(func.count(func.distinct(Checkin.user_id))).scalar() or 0

    today = datetime.now(timezone.utc).date()
    today_start = datetime.combine(today, datetime.min.time())

    total_employees = db.query(User).filter(User.role == UserRole.USER, User.is_active == True).count()

    today_checkins_q = db.query(Checkin).filter(Checkin.server_received_at >= today_start)
    if location_id is not None:
        today_checkins_q = today_checkins_q.filter(Checkin.location_id == location_id)

    present_user_ids = {
        row[0]
        for row in today_checkins_q.filter(
            Checkin.verification_status != VerificationStatus.REJECTED
        )
        .with_entities(Checkin.user_id)
        .distinct()
        .all()
    }
    late_today = (
        today_checkins_q.filter(
            Checkin.is_late == True,
            Checkin.verification_status != VerificationStatus.REJECTED,
        )
        .with_entities(func.count(func.distinct(Checkin.user_id)))
        .scalar()
        or 0
    )

    on_leave_ids = {
        row[0]
        for row in db.query(LeaveRequest.user_id)
        .filter(
            LeaveRequest.status == LeaveStatus.APPROVED,
            LeaveRequest.start_date <= today,
            LeaveRequest.end_date >= today,
        )
        .distinct()
        .all()
    }

    present_today = len(present_user_ids)
    on_leave_today = len(on_leave_ids)
    absent_today = max(0, total_employees - len(present_user_ids | on_leave_ids))
    missing_checkouts_count = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.work_date < today,
            AttendanceRecord.missing_checkout == True,
        )
        .count()
    )

    return AttendanceSummaryReport(
        total_checkins=total,
        verified_checkins=verified,
        pending_review_checkins=pending,
        rejected_checkins=rejected,
        unique_users_checked_in=unique_users,
        total_employees=total_employees,
        present_today=present_today,
        absent_today=absent_today,
        late_today=late_today,
        on_leave_today=on_leave_today,
        missing_checkouts_count=missing_checkouts_count,
    )


@router.get(
    "/reports/analytics",
    response_model=AnalyticsReportResponse,
    summary="Get workforce attendance analytics, daily trends, and department metrics (Admin only)",
)
def get_attendance_analytics(
    days: int = Query(30, ge=7, le=90),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    today = datetime.now(timezone.utc).date()
    start_day = today - timedelta(days=days - 1)
    start_dt = datetime.combine(start_day, datetime.min.time())

    checkins = db.query(Checkin).filter(Checkin.server_received_at >= start_dt).all()
    records = db.query(AttendanceRecord).filter(AttendanceRecord.work_date >= start_day).all()
    employees = db.query(User).filter(User.role == UserRole.USER, User.is_active == True).all()

    # Daily trends map
    trend_map: Dict[str, Dict[str, int]] = {}
    for i in range(days):
        d_str = (start_day + timedelta(days=i)).isoformat()
        trend_map[d_str] = {"total": 0, "verified": 0, "late": 0, "rejected": 0}

    for c in checkins:
        d_str = c.server_received_at.date().isoformat()
        if d_str in trend_map:
            trend_map[d_str]["total"] += 1
            if c.verification_status == VerificationStatus.VERIFIED:
                trend_map[d_str]["verified"] += 1
            elif c.verification_status == VerificationStatus.REJECTED:
                trend_map[d_str]["rejected"] += 1
            if c.is_late:
                trend_map[d_str]["late"] += 1

    daily_trends = [DailyTrendPoint(date=k, **v) for k, v in trend_map.items()]

    # Working hours & late/missing summary
    completed_minutes = [r.working_minutes for r in records if r.working_minutes > 0]
    avg_hours = round((sum(completed_minutes) / len(completed_minutes)) / 60.0, 2) if completed_minutes else 0.0
    total_late = sum(1 for r in records if r.is_late)
    total_missing = sum(1 for r in records if r.missing_checkout and r.work_date < today)

    present_records = [
        r for r in records if r.status in (AttendanceStatus.PRESENT, AttendanceStatus.LATE, AttendanceStatus.HALF_DAY)
    ]
    denom = max(1, len(employees) * max(1, min(days, 22)))
    monthly_pct = round(min(100.0, (len(present_records) / denom) * 100.0), 1) if employees else 0.0

    # Department breakdown
    dept_buckets: Dict[str, Dict] = {}
    for emp in employees:
        dept = emp.department or "General"
        dept_buckets.setdefault(dept, {"employees": 0, "present_records": 0, "late_records": 0, "minutes": []})
        dept_buckets[dept]["employees"] += 1

    for r in records:
        dept = (r.user.department if r.user and r.user.department else "General")
        dept_buckets.setdefault(dept, {"employees": 0, "present_records": 0, "late_records": 0, "minutes": []})
        if r.status in (AttendanceStatus.PRESENT, AttendanceStatus.LATE, AttendanceStatus.HALF_DAY, AttendanceStatus.MISSING_CHECKOUT):
            dept_buckets[dept]["present_records"] += 1
        if r.is_late:
            dept_buckets[dept]["late_records"] += 1
        if r.working_minutes > 0:
            dept_buckets[dept]["minutes"].append(r.working_minutes)

    department_stats = [
        DepartmentStat(
            department=dept,
            employees=info["employees"],
            present_records=info["present_records"],
            late_records=info["late_records"],
            avg_working_minutes=round(sum(info["minutes"]) / len(info["minutes"]), 1) if info["minutes"] else 0.0,
        )
        for dept, info in sorted(dept_buckets.items())
    ]

    return AnalyticsReportResponse(
        period_days=days,
        monthly_attendance_percentage=monthly_pct,
        average_working_hours=avg_hours,
        total_late_arrivals=total_late,
        total_missing_checkouts=total_missing,
        daily_trends=daily_trends,
        department_stats=department_stats,
    )


@router.get(
    "/audit-logs",
    response_model=List[AuditLogResponse],
    summary="List security and administrative audit logs (Admin only)",
)
def list_audit_logs(
    action: Optional[str] = None,
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    query = db.query(AuditLog)
    if action:
        query = query.filter(AuditLog.action.ilike(f"%{action}%"))
    logs = query.order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [
        AuditLogResponse(
            id=log.id,
            actor_user_id=log.actor_user_id,
            actor_name=log.actor.name if log.actor else None,
            actor_email=log.actor.email if log.actor else None,
            action=log.action,
            target_type=log.target_type,
            target_id=log.target_id,
            details=log.details,
            ip_address=log.ip_address,
            created_at=log.created_at,
        )
        for log in logs
    ]
