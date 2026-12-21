import os
from datetime import datetime, timezone, timedelta, date
from typing import Optional, List
from dateutil import parser as date_parser
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form, Query
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.config import settings
from app.database import get_db
from app.models.user import User, UserRole
from app.models.location import Location, UserLocationAssignment, LocationType
from app.models.checkin import (
    Checkin,
    Checkout,
    AttendanceRecord,
    VerificationStatus,
    AttendanceMode,
    AttendanceStatus,
)
from app.models.workforce import FaceVerificationRecord, EmployeeLocationHistory
from app.models.audit_log import AuditLog
from app.schemas.checkin import (
    CheckinResponse,
    CheckinListResponse,
    CheckoutResponse,
    AttendanceRecordResponse,
    TodayStatusResponse,
    FaceMatchSummary,
)
from app.api.deps import get_current_user
from app.services.geo import validate_proximity, detect_gps_anomalies, haversine_distance
from app.services.storage import storage_service
from app.services.face import face_service
from app.services.realtime import ws_manager, create_notification

router = APIRouter(prefix="/checkins", tags=["Check-ins"])


def _compute_lateness(user: User, check_dt_utc: datetime) -> tuple[bool, int]:
    """Compare check-in time (HH:MM) against user's shift_start_time + grace_period_minutes."""
    try:
        hh, mm = map(int, (user.shift_start_time or "09:00").split(":"))
    except Exception:
        hh, mm = 9, 0
    shift_start = check_dt_utc.replace(hour=hh, minute=mm, second=0, microsecond=0)
    grace_limit = shift_start + timedelta(minutes=user.grace_period_minutes or 15)
    if check_dt_utc > grace_limit:
        late_mins = max(1, int((check_dt_utc - shift_start).total_seconds() // 60))
        return True, late_mins
    return False, 0


def _build_checkin_response(checkin: Checkin) -> CheckinResponse:
    """Helper to populate relations and secure photo URL."""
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


def _build_record_response(rec: AttendanceRecord) -> AttendanceRecordResponse:
    return AttendanceRecordResponse(
        id=rec.id,
        user_id=rec.user_id,
        work_date=rec.work_date,
        checkin_id=rec.checkin_id,
        checkout_id=rec.checkout_id,
        location_id=rec.location_id,
        attendance_mode=rec.attendance_mode,
        status=rec.status,
        checkin_time=rec.checkin_time,
        checkout_time=rec.checkout_time,
        working_minutes=rec.working_minutes,
        late_minutes=rec.late_minutes,
        is_late=rec.is_late,
        missing_checkout=rec.missing_checkout,
        user_name=rec.user.name if rec.user else None,
        user_email=rec.user.email if rec.user else None,
        department=rec.user.department if rec.user else None,
        location_name=rec.location.name if rec.location else None,
    )


@router.post(
    "",
    response_model=CheckinResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit attendance check-in with GPS telemetry, mode policy, and photo verification",
)
async def submit_checkin(
    location_id: int = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    accuracy_meters: float = Form(...),
    captured_at: str = Form(...),
    attendance_mode: AttendanceMode = Form(AttendanceMode.OFFICE),
    is_mock_location: bool = Form(False),
    photo: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # 1. User state & allowed mode validation
    if not current_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been deactivated.",
        )

    allowed_modes = {m.strip().upper() for m in (current_user.allowed_attendance_modes or "OFFICE,FIELD,REMOTE").split(",") if m.strip()}
    if current_user.role != UserRole.ADMIN and attendance_mode.value not in allowed_modes:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Attendance mode '{attendance_mode.value}' is not enabled for your account.",
        )

    # 2. Location validation
    location = db.query(Location).filter(Location.id == location_id).first()
    if not location or not location.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Target attendance location not found or inactive.",
        )

    # 3. User-Location assignment validation
    if current_user.role != UserRole.ADMIN:
        assignment = (
            db.query(UserLocationAssignment)
            .filter(
                UserLocationAssignment.user_id == current_user.id,
                UserLocationAssignment.location_id == location_id,
            )
            .first()
        )
        if not assignment:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"You are not assigned to '{location.name}'. Please contact an administrator.",
            )
        today = datetime.now(timezone.utc).date()
        if (assignment.start_date and today < assignment.start_date) or (
            assignment.end_date and today > assignment.end_date
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Your assignment to '{location.name}' is not active today.",
            )

    # 4. Duplicate submission prevention (cooldown of 60 seconds)
    server_now = datetime.now(timezone.utc)
    server_now_naive = server_now.replace(tzinfo=None)
    cooldown_threshold = server_now_naive - timedelta(seconds=60)
    recent_checkin = (
        db.query(Checkin)
        .filter(
            Checkin.user_id == current_user.id,
            Checkin.location_id == location_id,
            Checkin.server_received_at >= cooldown_threshold,
        )
        .first()
    )
    if recent_checkin:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="A check-in was submitted recently. Please wait at least 60 seconds between submissions.",
        )

    # 5. Parse and validate capture timestamp
    try:
        parsed_captured_at = date_parser.isoparse(captured_at)
        if parsed_captured_at.tzinfo is None:
            parsed_captured_at = parsed_captured_at.replace(tzinfo=timezone.utc)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid 'captured_at' timestamp format. Must be an ISO 8601 string.",
        )

    time_skew = abs((server_now - parsed_captured_at).total_seconds())
    has_excessive_time_skew = time_skew > settings.MAX_TIME_SKEW_SECONDS

    # 6. GPS Anomaly & Impossible Travel Detection
    prev_checkin = (
        db.query(Checkin)
        .filter(Checkin.user_id == current_user.id)
        .order_by(Checkin.server_received_at.desc())
        .first()
    )
    prev_ping = (
        db.query(EmployeeLocationHistory)
        .filter(EmployeeLocationHistory.user_id == current_user.id)
        .order_by(EmployeeLocationHistory.server_received_at.desc())
        .first()
    )
    prev_lat = prev_lon = prev_time = None
    if prev_ping and (not prev_checkin or prev_ping.server_received_at >= prev_checkin.server_received_at):
        prev_lat, prev_lon, prev_time = prev_ping.latitude, prev_ping.longitude, prev_ping.server_received_at
    elif prev_checkin:
        prev_lat, prev_lon, prev_time = prev_checkin.latitude, prev_checkin.longitude, prev_checkin.server_received_at

    anomalies = detect_gps_anomalies(
        current_lat=latitude,
        current_lon=longitude,
        current_time=server_now_naive,
        is_mock_location=is_mock_location,
        accuracy_meters=accuracy_meters,
        prev_lat=prev_lat,
        prev_lon=prev_lon,
        prev_time=prev_time,
    )

    # 7. Authoritative Server Geofence & Accuracy Verification (per mode)
    is_eligible, distance, is_accuracy_acceptable, _ = validate_proximity(
        user_lat=latitude,
        user_lon=longitude,
        user_accuracy=accuracy_meters,
        loc_lat=location.latitude,
        loc_lon=location.longitude,
        allowed_radius=location.allowed_radius_meters,
        max_accuracy_threshold=settings.MAX_ACCURACY_THRESHOLD_METERS,
    )

    review_notes: List[str] = []
    if has_excessive_time_skew:
        review_notes.append(
            f"Time skew detected: device capture time differs from server time by {int(time_skew)}s "
            f"(threshold: {settings.MAX_TIME_SKEW_SECONDS}s)."
        )
    if anomalies:
        review_notes.extend(anomalies)

    is_within_radius = distance <= location.allowed_radius_meters

    if is_mock_location:
        verification_status = VerificationStatus.REJECTED
    elif attendance_mode == AttendanceMode.REMOTE or location.location_type == LocationType.REMOTE:
        # Remote mode checks GPS accuracy & anomalies without strict perimeter enforcement,
        # routing suspicious or low-accuracy remote check-ins for review
        if anomalies or not is_accuracy_acceptable or has_excessive_time_skew:
            verification_status = VerificationStatus.PENDING_REVIEW
            review_notes.append(
                f"Remote check-in flagged for supervisor review (accuracy ±{accuracy_meters:.1f}m)."
            )
        else:
            verification_status = VerificationStatus.VERIFIED
            review_notes.append(
                f"Remote check-in policy-verified (±{accuracy_meters:.1f}m GPS accuracy)."
            )
    else:
        if not is_accuracy_acceptable:
            if is_within_radius:
                verification_status = VerificationStatus.PENDING_REVIEW
                review_notes.append(
                    f"Flagged for review due to poor GPS accuracy (±{accuracy_meters:.1f}m > "
                    f"{settings.MAX_ACCURACY_THRESHOLD_METERS}m threshold). Distance: {distance:.1f}m."
                )
            else:
                verification_status = VerificationStatus.REJECTED
                review_notes.append(
                    f"Rejected: Outside geofence ({distance:.1f}m > {location.allowed_radius_meters}m) "
                    f"with poor accuracy (±{accuracy_meters:.1f}m)."
                )
        elif is_within_radius:
            if has_excessive_time_skew or anomalies:
                verification_status = VerificationStatus.PENDING_REVIEW
            else:
                verification_status = VerificationStatus.VERIFIED
                review_notes.append(
                    f"Auto-verified: Within geofence ({distance:.1f}m <= {location.allowed_radius_meters}m) "
                    f"with acceptable accuracy (±{accuracy_meters:.1f}m)."
                )
        else:
            verification_status = VerificationStatus.REJECTED
            review_notes.append(
                f"Rejected: Outside allowed radius ({distance:.1f}m > {location.allowed_radius_meters}m allowed)."
            )

    # 8. Secure photo storage & optional/required Face Verification
    photo_bytes = await photo.read()
    storage_service.validate_and_process_image(photo_bytes, photo.filename or "photo.jpg")
    await photo.seek(0)
    photo_key = await storage_service.save_photo(photo, user_id=current_user.id)

    face_result = None
    if current_user.face_embedding_json or location.require_face_match:
        face_result = face_service.compare_with_reference(photo_bytes, current_user.face_embedding_json)
        if location.require_face_match and not face_result["matched"]:
            if verification_status == VerificationStatus.VERIFIED:
                verification_status = VerificationStatus.PENDING_REVIEW
            review_notes.append(
                f"Face match review required: confidence={face_result['confidence_level']} "
                f"(score={face_result['similarity_score']})."
            )
        elif face_result["confidence_level"] == "LOW" and verification_status == VerificationStatus.VERIFIED:
            verification_status = VerificationStatus.PENDING_REVIEW
            review_notes.append(
                f"Low face confidence ({face_result['similarity_score']}) routed for admin review."
            )

    # 9. Late Arrival calculation
    is_late, late_minutes = _compute_lateness(current_user, server_now_naive)

    # 10. Create Checkin database record
    checkin = Checkin(
        user_id=current_user.id,
        location_id=location.id,
        photo_key=photo_key,
        latitude=latitude,
        longitude=longitude,
        accuracy_meters=accuracy_meters,
        distance_meters=distance,
        attendance_mode=attendance_mode,
        is_mock_location=is_mock_location,
        anomaly_flags=" | ".join(anomalies) if anomalies else None,
        is_late=is_late,
        late_minutes=late_minutes,
        captured_at=parsed_captured_at.replace(tzinfo=None),
        server_received_at=server_now_naive,
        verification_status=verification_status,
        review_notes=" | ".join(review_notes) if review_notes else None,
    )
    db.add(checkin)
    db.flush()

    if face_result is not None:
        face_rec = FaceVerificationRecord(
            user_id=current_user.id,
            checkin_id=checkin.id,
            similarity_score=face_result["similarity_score"],
            threshold=face_result["threshold"],
            confidence_level=face_result["confidence_level"],
            liveness_score=face_result["liveness_score"],
            liveness_passed=face_result["liveness_passed"],
            matched=face_result["matched"],
            method=face_result["method"],
            notes=face_result["notes"],
        )
        db.add(face_rec)

    # 11. Consolidate daily AttendanceRecord
    work_date = server_now_naive.date()
    if verification_status == VerificationStatus.REJECTED:
        rec_status = AttendanceStatus.REJECTED
    elif verification_status == VerificationStatus.PENDING_REVIEW:
        rec_status = AttendanceStatus.PENDING_REVIEW
    elif is_late:
        rec_status = AttendanceStatus.LATE
    else:
        rec_status = AttendanceStatus.PRESENT

    existing_record = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.user_id == current_user.id,
            AttendanceRecord.work_date == work_date,
        )
        .first()
    )
    if existing_record and existing_record.checkin_id is None:
        existing_record.checkin_id = checkin.id
        existing_record.location_id = location.id
        existing_record.attendance_mode = attendance_mode
        existing_record.status = rec_status
        existing_record.checkin_time = server_now_naive
        existing_record.is_late = is_late
        existing_record.late_minutes = late_minutes
        existing_record.missing_checkout = verification_status != VerificationStatus.REJECTED
    elif not existing_record:
        db.add(
            AttendanceRecord(
                user_id=current_user.id,
                work_date=work_date,
                checkin_id=checkin.id,
                location_id=location.id,
                attendance_mode=attendance_mode,
                status=rec_status,
                checkin_time=server_now_naive,
                is_late=is_late,
                late_minutes=late_minutes,
                missing_checkout=verification_status != VerificationStatus.REJECTED,
            )
        )

    # 12. Audit log entry
    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="CHECKIN_SUBMITTED",
            target_type="checkin",
            target_id=str(checkin.id),
            details=f"mode={attendance_mode.value}; status={verification_status.value}; distance={distance}m",
            created_at=server_now_naive,
        )
    )
    db.commit()
    db.refresh(checkin)

    resp = _build_checkin_response(checkin)

    # 13. Real-time WebSocket event & Admin Notification for flagged/mock events
    ws_manager.dispatch_async(
        ws_manager.broadcast_to_admins(
            "checkin_submitted",
            {
                "checkin_id": checkin.id,
                "user_id": current_user.id,
                "user_name": current_user.name,
                "location_name": location.name,
                "verification_status": verification_status.value,
                "attendance_mode": attendance_mode.value,
                "is_late": is_late,
            },
        )
    )

    if anomalies or verification_status == VerificationStatus.PENDING_REVIEW:
        create_notification(
            db,
            title=f"Attention: Check-in {verification_status.value.replace('_', ' ')}",
            message=f"{current_user.name} at {location.name} ({attendance_mode.value}): {review_notes[0] if review_notes else 'Needs review'}",
            category="SECURITY" if anomalies else "ATTENDANCE",
            target_role="ADMIN",
            related_type="Checkin",
            related_id=str(checkin.id),
        )

    return resp


@router.post(
    "/checkout",
    response_model=CheckoutResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Check out from today's active check-in and compute working hours",
)
async def submit_checkout(
    checkin_id: Optional[int] = Form(None),
    latitude: float = Form(...),
    longitude: float = Form(...),
    accuracy_meters: float = Form(15.0),
    is_mock_location: bool = Form(False),
    notes: Optional[str] = Form(None),
    captured_at: Optional[str] = Form(None),
    photo: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not current_user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Your account has been deactivated.")

    if checkin_id is not None:
        checkin = db.query(Checkin).filter(Checkin.id == checkin_id).first()
        if not checkin:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Check-in not found.")
        if checkin.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot check out another user's check-in.")
    else:
        # Find most recent check-in without a checkout
        checkin = (
            db.query(Checkin)
            .outerjoin(Checkout, Checkin.id == Checkout.checkin_id)
            .filter(
                Checkin.user_id == current_user.id,
                Checkin.verification_status != VerificationStatus.REJECTED,
                Checkout.id.is_(None),
            )
            .order_by(Checkin.server_received_at.desc())
            .first()
        )
        if not checkin:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No open check-in found to check out from.",
            )

    if checkin.checkout is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You have already checked out for this attendance session.",
        )

    server_now = datetime.now(timezone.utc)
    server_now_naive = server_now.replace(tzinfo=None)
    if captured_at:
        try:
            parsed_cap = date_parser.isoparse(captured_at).replace(tzinfo=None)
        except Exception:
            parsed_cap = server_now_naive
    else:
        parsed_cap = server_now_naive

    photo_key = None
    if photo is not None and photo.filename:
        photo_key = await storage_service.save_photo(photo, user_id=current_user.id)

    checkout = Checkout(
        user_id=current_user.id,
        checkin_id=checkin.id,
        location_id=checkin.location_id,
        photo_key=photo_key,
        latitude=latitude,
        longitude=longitude,
        accuracy_meters=accuracy_meters,
        is_mock_location=is_mock_location,
        notes=notes.strip() if notes else None,
        captured_at=parsed_cap,
        server_received_at=server_now_naive,
    )
    db.add(checkout)
    db.flush()

    working_minutes = max(0, int((server_now_naive - checkin.server_received_at).total_seconds() // 60))

    record = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.checkin_id == checkin.id)
        .first()
    )
    if record:
        record.checkout_id = checkout.id
        record.checkout_time = server_now_naive
        record.working_minutes = working_minutes
        record.missing_checkout = False
        if record.status in (AttendanceStatus.PRESENT, AttendanceStatus.LATE) and working_minutes < 240:
            # Mark half-day if shift duration under 4 hours and checkout is on a prior/same completed shift
            if working_minutes >= 1:
                record.status = AttendanceStatus.HALF_DAY if not record.is_late else AttendanceStatus.LATE
    else:
        db.add(
            AttendanceRecord(
                user_id=current_user.id,
                work_date=checkin.server_received_at.date(),
                checkin_id=checkin.id,
                checkout_id=checkout.id,
                location_id=checkin.location_id,
                attendance_mode=checkin.attendance_mode,
                status=AttendanceStatus.LATE if checkin.is_late else AttendanceStatus.PRESENT,
                checkin_time=checkin.server_received_at,
                checkout_time=server_now_naive,
                working_minutes=working_minutes,
                late_minutes=checkin.late_minutes,
                is_late=checkin.is_late,
                missing_checkout=False,
            )
        )

    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="CHECKOUT_SUBMITTED",
            target_type="checkout",
            target_id=str(checkout.id),
            details=f"checkin_id={checkin.id}; working_minutes={working_minutes}",
            created_at=server_now_naive,
        )
    )
    db.commit()
    db.refresh(checkout)

    ws_manager.dispatch_async(
        ws_manager.broadcast_to_admins(
            "checkout_completed",
            {
                "checkout_id": checkout.id,
                "checkin_id": checkin.id,
                "user_id": current_user.id,
                "user_name": current_user.name,
                "working_minutes": working_minutes,
            },
        )
    )

    return CheckoutResponse.model_validate(checkout)


@router.get(
    "/today/status",
    response_model=TodayStatusResponse,
    summary="Get employee's check-in/check-out status for today and any missing check-out alerts",
)
def get_today_status(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    today = now_naive.date()
    today_start = datetime.combine(today, datetime.min.time())

    # Latest check-in today (not rejected)
    today_checkin = (
        db.query(Checkin)
        .filter(
            Checkin.user_id == current_user.id,
            Checkin.server_received_at >= today_start,
            Checkin.verification_status != VerificationStatus.REJECTED,
        )
        .order_by(Checkin.server_received_at.desc())
        .first()
    )

    today_record = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.user_id == current_user.id,
            AttendanceRecord.work_date == today,
        )
        .first()
    )

    # Detect unclosed records from previous days (missing checkouts)
    prev_missing = (
        db.query(AttendanceRecord)
        .filter(
            AttendanceRecord.user_id == current_user.id,
            AttendanceRecord.work_date < today,
            AttendanceRecord.missing_checkout == True,
        )
        .order_by(AttendanceRecord.work_date.desc())
        .limit(10)
        .all()
    )
    for rec in prev_missing:
        if rec.status in (AttendanceStatus.PRESENT, AttendanceStatus.LATE):
            rec.status = AttendanceStatus.MISSING_CHECKOUT
    if prev_missing:
        db.commit()

    elapsed_mins = 0
    is_checked_in = False
    is_checked_out = False
    if today_checkin:
        is_checked_in = True
        if today_checkin.checkout:
            is_checked_out = True
            elapsed_mins = max(
                0,
                int((today_checkin.checkout.server_received_at - today_checkin.server_received_at).total_seconds() // 60),
            )
        else:
            elapsed_mins = max(0, int((now_naive - today_checkin.server_received_at).total_seconds() // 60))

    return TodayStatusResponse(
        work_date=today,
        is_checked_in=is_checked_in,
        is_checked_out=is_checked_out,
        active_checkin=_build_checkin_response(today_checkin) if today_checkin else None,
        today_record=_build_record_response(today_record) if today_record else None,
        elapsed_working_minutes=elapsed_mins,
        has_missing_previous_checkout=len(prev_missing) > 0,
        missing_checkout_dates=[r.work_date for r in prev_missing],
    )


@router.get(
    "/records/me",
    response_model=List[AttendanceRecordResponse],
    summary="List authenticated user's daily attendance records (working hours, late status, checkouts)",
)
def get_my_attendance_records(
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    records = (
        db.query(AttendanceRecord)
        .filter(AttendanceRecord.user_id == current_user.id)
        .order_by(desc(AttendanceRecord.work_date))
        .offset(offset)
        .limit(limit)
        .all()
    )
    return [_build_record_response(r) for r in records]


@router.get(
    "/me",
    response_model=CheckinListResponse,
    summary="List authenticated user's attendance check-in history",
)
def get_my_checkins(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(Checkin).filter(Checkin.user_id == current_user.id)
    total = query.count()
    items = query.order_by(desc(Checkin.server_received_at)).offset(offset).limit(limit).all()

    return CheckinListResponse(
        items=[_build_checkin_response(c) for c in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{checkin_id}",
    response_model=CheckinResponse,
    summary="Get single check-in details (restricted to owner or administrator)",
)
def get_checkin(
    checkin_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    checkin = db.query(Checkin).filter(Checkin.id == checkin_id).first()
    if not checkin:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Check-in record not found.",
        )

    if checkin.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access forbidden: You cannot view another employee's attendance record.",
        )

    return _build_checkin_response(checkin)


@router.get(
    "/{checkin_id}/photo",
    summary="View private verification photo (restricted to owner or administrator)",
)
def get_checkin_photo(
    checkin_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    checkin = db.query(Checkin).filter(Checkin.id == checkin_id).first()
    if not checkin:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Check-in record not found.",
        )

    if checkin.user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access forbidden: You cannot access another employee's verification photograph.",
        )

    if storage_service.backend == "s3":
        photo_data = storage_service.get_photo_bytes(checkin.photo_key)
        if not photo_data:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Photograph file not found on storage.",
            )
        raw_bytes, media_type = photo_data
        return Response(
            content=raw_bytes,
            media_type=media_type,
            headers={
                "Cache-Control": "private, max-age=3600",
                "Content-Disposition": f"inline; filename=checkin_{checkin.id}",
            },
        )

    local_path = storage_service.get_local_photo_path(checkin.photo_key)
    if not local_path or not os.path.exists(local_path):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Photograph file not found on storage.",
        )

    ext = os.path.splitext(local_path)[1].lower()
    media_types = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
    }
    media_type = media_types.get(ext, "image/jpeg")

    return FileResponse(
        local_path,
        media_type=media_type,
        headers={
            "Cache-Control": "private, max-age=3600",
            "Content-Disposition": f"inline; filename=checkin_{checkin.id}{ext}",
        },
    )
