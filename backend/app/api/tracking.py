from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.database import get_db
from app.api.deps import get_current_user, get_current_active_admin
from app.core.rate_limit import tracking_rate_limiter
from app.models.user import User, UserRole
from app.models.location import Location, UserLocationAssignment
from app.models.checkin import Checkin, VerificationStatus, AttendanceRecord
from app.models.workforce import EmployeeLocationHistory
from app.schemas.workforce import (
    LocationPingRequest,
    EmployeeLocationHistoryResponse,
    LiveEmployeePositionResponse,
)
from app.services.geo import haversine_distance, detect_gps_anomalies
from app.services.realtime import ws_manager, create_notification

router = APIRouter(prefix="/tracking", tags=["Live Tracking"])


def _to_history_response(row: EmployeeLocationHistory) -> EmployeeLocationHistoryResponse:
    return EmployeeLocationHistoryResponse(
        id=row.id,
        user_id=row.user_id,
        latitude=row.latitude,
        longitude=row.longitude,
        accuracy_meters=row.accuracy_meters,
        speed_mps=row.speed_mps,
        battery_level=row.battery_level,
        is_mock_location=row.is_mock_location,
        inside_location_id=row.inside_location_id,
        inside_location_name=row.inside_location.name if row.inside_location else None,
        geofence_event=row.geofence_event,
        recorded_at=row.recorded_at,
        server_received_at=row.server_received_at,
    )


@router.post(
    "/ping",
    response_model=EmployeeLocationHistoryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit periodic employee location telemetry during authorized work hours",
)
def record_location_ping(
    payload: LocationPingRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    tracking_rate_limiter.check_rate_limit(request, identifier=f"track:{current_user.id}")
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    recorded_at = (
        payload.recorded_at.replace(tzinfo=None)
        if payload.recorded_at
        else now_naive
    )

    # Check user's assigned locations for geofence enter/exit transitions
    today = now_naive.date()
    assigned_locs = (
        db.query(Location)
        .join(UserLocationAssignment, Location.id == UserLocationAssignment.location_id)
        .filter(
            UserLocationAssignment.user_id == current_user.id,
            Location.is_active == True,
            (UserLocationAssignment.start_date.is_(None)) | (UserLocationAssignment.start_date <= today),
            (UserLocationAssignment.end_date.is_(None)) | (UserLocationAssignment.end_date >= today),
        )
        .all()
    )

    inside_loc: Optional[Location] = None
    best_dist = float("inf")
    for loc in assigned_locs:
        dist = haversine_distance(payload.latitude, payload.longitude, loc.latitude, loc.longitude)
        if dist <= loc.allowed_radius_meters and dist < best_dist:
            best_dist = dist
            inside_loc = loc

    prev_ping = (
        db.query(EmployeeLocationHistory)
        .filter(EmployeeLocationHistory.user_id == current_user.id)
        .order_by(EmployeeLocationHistory.server_received_at.desc())
        .first()
    )

    prev_loc_id = prev_ping.inside_location_id if prev_ping else None
    curr_loc_id = inside_loc.id if inside_loc else None

    if prev_loc_id is None and curr_loc_id is not None:
        geofence_event = "ENTER"
    elif prev_loc_id is not None and curr_loc_id is None:
        geofence_event = "EXIT"
    elif curr_loc_id is not None and prev_loc_id != curr_loc_id:
        geofence_event = "ENTER"
    elif curr_loc_id is not None:
        geofence_event = "INSIDE"
    else:
        geofence_event = "OUTSIDE"

    anomalies = detect_gps_anomalies(
        current_lat=payload.latitude,
        current_lon=payload.longitude,
        current_time=now_naive,
        is_mock_location=payload.is_mock_location,
        accuracy_meters=payload.accuracy_meters,
        prev_lat=prev_ping.latitude if prev_ping else None,
        prev_lon=prev_ping.longitude if prev_ping else None,
        prev_time=prev_ping.server_received_at if prev_ping else None,
    )

    entry = EmployeeLocationHistory(
        user_id=current_user.id,
        latitude=payload.latitude,
        longitude=payload.longitude,
        accuracy_meters=payload.accuracy_meters,
        speed_mps=payload.speed_mps,
        battery_level=payload.battery_level,
        is_mock_location=payload.is_mock_location or bool(anomalies),
        inside_location_id=curr_loc_id,
        geofence_event=geofence_event,
        recorded_at=recorded_at,
        server_received_at=now_naive,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    ws_manager.dispatch_async(
        ws_manager.broadcast_to_admins(
            "location_update",
            {
                "user_id": current_user.id,
                "user_name": current_user.name,
                "latitude": entry.latitude,
                "longitude": entry.longitude,
                "accuracy_meters": entry.accuracy_meters,
                "inside_location_name": inside_loc.name if inside_loc else None,
                "geofence_event": geofence_event,
                "is_mock_location": entry.is_mock_location,
                "last_updated": entry.server_received_at.isoformat(),
            },
        )
    )

    if geofence_event in ("ENTER", "EXIT"):
        site_name = inside_loc.name if inside_loc else (prev_ping.inside_location.name if prev_ping and prev_ping.inside_location else "Work Geofence")
        ist_now_str = (now_naive + timedelta(hours=5, minutes=30)).strftime("%I:%M %p")
        today_record = (
            db.query(AttendanceRecord)
            .filter(
                AttendanceRecord.user_id == current_user.id,
                AttendanceRecord.work_date == now_naive.date(),
            )
            .first()
        )

        if geofence_event == "EXIT":
            notif_msg = f"{current_user.name} exited {site_name} at {ist_now_str} IST (±{payload.accuracy_meters:.0f}m)."
            if today_record:
                note_entry = f"Exited {site_name} at {ist_now_str}"
                today_record.notes = f"{today_record.notes} | {note_entry}" if today_record.notes else note_entry
                db.commit()
        else:
            last_exit = (
                db.query(EmployeeLocationHistory)
                .filter(
                    EmployeeLocationHistory.user_id == current_user.id,
                    EmployeeLocationHistory.geofence_event == "EXIT",
                    EmployeeLocationHistory.server_received_at >= datetime(now_naive.year, now_naive.month, now_naive.day),
                )
                .order_by(EmployeeLocationHistory.server_received_at.desc())
                .first()
            )
            if last_exit:
                exit_ist_str = (last_exit.server_received_at + timedelta(hours=5, minutes=30)).strftime("%I:%M %p")
                mins_outside = max(1, int((now_naive - last_exit.server_received_at).total_seconds() // 60))
                notif_msg = f"{current_user.name} returned to {site_name} at {ist_now_str} IST (outside {mins_outside} min, from {exit_ist_str})."
                if today_record:
                    note_entry = f"Outside {site_name}: {exit_ist_str} - {ist_now_str} ({mins_outside}m)"
                    today_record.notes = f"{today_record.notes} | {note_entry}" if today_record.notes else note_entry
                    db.commit()
            else:
                notif_msg = f"{current_user.name} entered {site_name} at {ist_now_str} IST (±{payload.accuracy_meters:.0f}m)."

        create_notification(
            db,
            title=f"Geofence {geofence_event}: {current_user.name}",
            message=notif_msg,
            category="GEOFENCE",
            target_role="ADMIN",
            related_type="User",
            related_id=str(current_user.id),
        )
        if geofence_event == "EXIT":
            ws_manager.dispatch_async(
                ws_manager.broadcast_to_admins(
                    "geofence_alert",
                    {
                        "user_id": current_user.id,
                        "user_name": current_user.name,
                        "site_name": site_name,
                        "accuracy_meters": payload.accuracy_meters,
                        "timestamp": now_naive.isoformat(),
                    },
                )
            )
    elif anomalies:
        create_notification(
            db,
            title=f"GPS Anomaly Detected: {current_user.name}",
            message=anomalies[0],
            category="SECURITY",
            target_role="ADMIN",
            related_type="User",
            related_id=str(current_user.id),
        )

    return _to_history_response(entry)


@router.get(
    "/me",
    response_model=List[EmployeeLocationHistoryResponse],
    summary="Get authenticated employee's own recent location history",
)
def get_my_location_history(
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(EmployeeLocationHistory)
        .filter(EmployeeLocationHistory.user_id == current_user.id)
        .order_by(EmployeeLocationHistory.server_received_at.desc())
        .limit(limit)
        .all()
    )
    return [_to_history_response(r) for r in rows]


@router.get(
    "/admin/live",
    response_model=List[LiveEmployeePositionResponse],
    summary="Get latest live coordinates for all tracked employees (Admin only)",
)
def get_live_employee_positions(
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    subq = (
        db.query(
            EmployeeLocationHistory.user_id,
            func.max(EmployeeLocationHistory.id).label("max_id"),
        )
        .group_by(EmployeeLocationHistory.user_id)
        .subquery()
    )
    latest_rows = (
        db.query(EmployeeLocationHistory)
        .join(subq, EmployeeLocationHistory.id == subq.c.max_id)
        .order_by(EmployeeLocationHistory.server_received_at.desc())
        .all()
    )

    today_start = datetime.combine(datetime.now(timezone.utc).date(), datetime.min.time())
    checked_in_user_ids = {
        row[0]
        for row in db.query(Checkin.user_id)
        .filter(
            Checkin.server_received_at >= today_start,
            Checkin.verification_status != VerificationStatus.REJECTED,
        )
        .distinct()
        .all()
    }

    results: List[LiveEmployeePositionResponse] = []
    for row in latest_rows:
        if not row.user:
            continue
        results.append(
            LiveEmployeePositionResponse(
                user_id=row.user_id,
                user_name=row.user.name,
                user_email=row.user.email,
                department=row.user.department,
                latitude=row.latitude,
                longitude=row.longitude,
                accuracy_meters=row.accuracy_meters,
                battery_level=row.battery_level,
                is_mock_location=row.is_mock_location,
                inside_location_id=row.inside_location_id,
                inside_location_name=row.inside_location.name if row.inside_location else None,
                geofence_event=row.geofence_event,
                last_updated=row.server_received_at,
                is_checked_in_today=row.user_id in checked_in_user_ids,
            )
        )
    return results


@router.get(
    "/admin/history/{user_id}",
    response_model=List[EmployeeLocationHistoryResponse],
    summary="Get location trail for a specific employee (Admin only)",
)
def get_employee_location_history(
    user_id: int,
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    rows = (
        db.query(EmployeeLocationHistory)
        .filter(EmployeeLocationHistory.user_id == user_id)
        .order_by(EmployeeLocationHistory.server_received_at.desc())
        .limit(limit)
        .all()
    )
    return [_to_history_response(r) for r in rows]
