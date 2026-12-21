from datetime import datetime, timezone
from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.deps import get_current_user
from app.models.user import User, UserRole
from app.models.location import Location, UserLocationAssignment, LocationType
from app.models.checkin import Checkin
from app.models.workforce import EmployeeLocationHistory
from app.schemas.location import (
    LocationResponse,
    CoordinateCheckRequest,
    CoordinateCheckResponse,
)
from app.services.geo import validate_proximity, detect_gps_anomalies, haversine_distance

router = APIRouter(prefix="/locations", tags=["Locations"])


@router.get(
    "",
    response_model=List[LocationResponse],
    status_code=status.HTTP_200_OK,
    summary="Get assigned locations for current user",
    description="Returns all active locations assigned to the authenticated user. Administrators see all active locations.",
)
def get_user_locations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role == UserRole.ADMIN:
        locations = db.query(Location).filter(Location.is_active == True).all()
        return [LocationResponse.model_validate(loc) for loc in locations]

    today = datetime.now(timezone.utc).date()
    assigned = (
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
    return [LocationResponse.model_validate(loc) for loc in assigned]


@router.get(
    "/{location_id}",
    response_model=LocationResponse,
    status_code=status.HTTP_200_OK,
    summary="Get location details",
    description="Returns details for a specific location if assigned to the user or if requester is an admin.",
)
def get_location_by_id(
    location_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    location = db.query(Location).filter(Location.id == location_id).first()
    if not location or not location.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Location not found or is currently inactive",
        )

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
                detail="You are not authorized to access this location",
            )

    return LocationResponse.model_validate(location)


@router.post(
    "/{location_id}/check",
    response_model=CoordinateCheckResponse,
    status_code=status.HTTP_200_OK,
    summary="Check current coordinates against location geofence",
    description="Validates GPS distance, accuracy, and anomaly signals against the location perimeter before opening the camera.",
)
def check_location_eligibility(
    location_id: int,
    payload: CoordinateCheckRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    location = db.query(Location).filter(Location.id == location_id).first()
    if not location or not location.is_active:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Location not found or inactive",
        )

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
                detail="You are not assigned to this location",
            )

    # Check latest prior GPS signal for impossible-travel anomaly detection
    last_ping = (
        db.query(EmployeeLocationHistory)
        .filter(EmployeeLocationHistory.user_id == current_user.id)
        .order_by(EmployeeLocationHistory.server_received_at.desc())
        .first()
    )
    last_checkin = (
        db.query(Checkin)
        .filter(Checkin.user_id == current_user.id)
        .order_by(Checkin.server_received_at.desc())
        .first()
    )

    prev_lat = prev_lon = prev_time = None
    if last_ping and (not last_checkin or last_ping.server_received_at >= last_checkin.server_received_at):
        prev_lat, prev_lon, prev_time = last_ping.latitude, last_ping.longitude, last_ping.server_received_at
    elif last_checkin:
        prev_lat, prev_lon, prev_time = last_checkin.latitude, last_checkin.longitude, last_checkin.server_received_at

    anomalies = detect_gps_anomalies(
        current_lat=payload.latitude,
        current_lon=payload.longitude,
        current_time=datetime.now(timezone.utc).replace(tzinfo=None),
        is_mock_location=payload.is_mock_location,
        accuracy_meters=payload.accuracy_meters,
        prev_lat=prev_lat,
        prev_lon=prev_lon,
        prev_time=prev_time,
    )

    if location.location_type == LocationType.REMOTE:
        dist = haversine_distance(payload.latitude, payload.longitude, location.latitude, location.longitude)
        is_acc_ok = payload.accuracy_meters <= 200.0
        is_eligible = is_acc_ok and not payload.is_mock_location
        msg = (
            "Remote attendance mode authorized (policy-verified GPS captured)."
            if is_eligible
            else "Remote attendance blocked due to mock GPS or unusable signal."
        )
        return CoordinateCheckResponse(
            is_eligible=is_eligible,
            distance_meters=dist,
            allowed_radius_meters=location.allowed_radius_meters,
            accuracy_meters=payload.accuracy_meters,
            is_accuracy_acceptable=is_acc_ok,
            anomaly_detected=bool(anomalies),
            message=msg,
        )

    is_eligible, distance, is_accuracy_ok, message = validate_proximity(
        user_lat=payload.latitude,
        user_lon=payload.longitude,
        user_accuracy=payload.accuracy_meters,
        loc_lat=location.latitude,
        loc_lon=location.longitude,
        allowed_radius=location.allowed_radius_meters,
    )

    if anomalies:
        is_eligible = False
        message = f"GPS anomaly detected: {anomalies[0]}"

    return CoordinateCheckResponse(
        is_eligible=is_eligible,
        distance_meters=distance,
        allowed_radius_meters=location.allowed_radius_meters,
        accuracy_meters=payload.accuracy_meters,
        is_accuracy_acceptable=is_accuracy_ok,
        anomaly_detected=bool(anomalies),
        message=message,
    )
