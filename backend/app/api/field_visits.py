from datetime import datetime, timezone, date
import os
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.deps import get_current_user, get_current_active_admin
from app.models.user import User, UserRole
from app.models.location import Location
from app.models.workforce import FieldVisit, FieldVisitStatus
from app.models.audit_log import AuditLog
from app.schemas.workforce import (
    FieldVisitCreateRequest,
    FieldVisitUpdateRequest,
    FieldVisitResponse,
)
from app.services.geo import validate_proximity
from app.services.storage import storage_service
from app.services.realtime import ws_manager, create_notification

router = APIRouter(prefix="/field-visits", tags=["Field Visits"])


def _to_visit_response(visit: FieldVisit) -> FieldVisitResponse:
    return FieldVisitResponse(
        id=visit.id,
        title=visit.title,
        client_name=visit.client_name,
        address=visit.address,
        latitude=visit.latitude,
        longitude=visit.longitude,
        allowed_radius_meters=visit.allowed_radius_meters,
        assigned_user_id=visit.assigned_user_id,
        assigned_user_name=visit.assigned_user.name if visit.assigned_user else None,
        assigned_user_email=visit.assigned_user.email if visit.assigned_user else None,
        assigned_by_id=visit.assigned_by_id,
        scheduled_date=visit.scheduled_date,
        status=visit.status,
        checkin_id=visit.checkin_id,
        started_at=visit.started_at,
        completed_at=visit.completed_at,
        start_latitude=visit.start_latitude,
        start_longitude=visit.start_longitude,
        end_latitude=visit.end_latitude,
        end_longitude=visit.end_longitude,
        start_photo_url=f"/field-visits/{visit.id}/photo/start" if visit.start_photo_key else None,
        completion_photo_url=f"/field-visits/{visit.id}/photo/completion" if visit.completion_photo_key else None,
        notes=visit.notes,
        created_at=visit.created_at,
        updated_at=visit.updated_at,
    )


@router.get(
    "/me",
    response_model=List[FieldVisitResponse],
    summary="List field visits assigned to the authenticated employee",
)
def get_my_field_visits(
    status_filter: Optional[FieldVisitStatus] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(FieldVisit).filter(FieldVisit.assigned_user_id == current_user.id)
    if status_filter:
        query = query.filter(FieldVisit.status == status_filter)
    visits = query.order_by(FieldVisit.scheduled_date.desc(), FieldVisit.id.desc()).all()
    return [_to_visit_response(v) for v in visits]


@router.get(
    "/me/sites",
    summary="List active sites/locations an employee can select for field work",
)
def get_selectable_field_sites(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    sites = db.query(Location).filter(Location.is_active == True).order_by(Location.name.asc()).all()
    return [
        {
            "id": s.id,
            "name": s.name,
            "address": s.address,
            "latitude": s.latitude,
            "longitude": s.longitude,
            "allowed_radius_meters": s.allowed_radius_meters,
            "location_type": s.location_type.value if hasattr(s.location_type, "value") else str(s.location_type),
        }
        for s in sites
    ]


@router.post(
    "/me/self-checkin",
    response_model=FieldVisitResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Employee self-logs a field site visit with duration and live photo",
)
async def self_log_field_visit(
    site_name: str = Form(...),
    duration_text: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    accuracy_meters: float = Form(15.0),
    is_mock_location: bool = Form(False),
    location_id: Optional[int] = Form(None),
    notes: Optional[str] = Form(None),
    photo: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if is_mock_location:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Simulated/mock GPS locations are not permitted for field visits.",
        )

    resolved_address = None
    if location_id:
        loc = db.query(Location).filter(Location.id == location_id, Location.is_active == True).first()
        if loc:
            resolved_address = loc.address or loc.name

    photo_key = await storage_service.save_photo(photo, user_id=current_user.id)
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    today_date = date.today()
    clean_site = site_name.strip()
    clean_duration = duration_text.strip()
    combined_notes = f"Duration: {clean_duration}"
    if notes and notes.strip():
        combined_notes += f" | {notes.strip()}"

    visit = FieldVisit(
        title=f"Field Work: {clean_site}",
        client_name=clean_site,
        address=resolved_address or clean_site,
        latitude=latitude,
        longitude=longitude,
        allowed_radius_meters=250.0,
        assigned_user_id=current_user.id,
        assigned_by_id=current_user.id,
        scheduled_date=today_date,
        status=FieldVisitStatus.COMPLETED,
        started_at=now_naive,
        completed_at=now_naive,
        start_latitude=latitude,
        start_longitude=longitude,
        end_latitude=latitude,
        end_longitude=longitude,
        start_photo_key=photo_key,
        completion_photo_key=photo_key,
        notes=combined_notes,
    )
    db.add(visit)
    db.flush()

    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="FIELD_VISIT_SELF_LOGGED",
            target_type="FieldVisit",
            target_id=str(visit.id),
            details=f"site={clean_site}; duration={clean_duration}",
        )
    )
    db.commit()
    db.refresh(visit)

    create_notification(
        db,
        title=f"Field Site Logged: {current_user.name}",
        message=f"{current_user.name} logged field work at {clean_site} ({clean_duration}).",
        category="FIELD_VISIT",
        recipient_user_id=None,
        target_role=UserRole.ADMIN,
        related_type="FieldVisit",
        related_id=str(visit.id),
    )

    return _to_visit_response(visit)


@router.post(
    "/{visit_id}/start",
    response_model=FieldVisitResponse,
    summary="Check in and start an assigned field visit with GPS + selfie",
)
async def start_field_visit(
    visit_id: int,
    latitude: float = Form(...),
    longitude: float = Form(...),
    accuracy_meters: float = Form(15.0),
    is_mock_location: bool = Form(False),
    notes: Optional[str] = Form(None),
    photo: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    visit = db.query(FieldVisit).filter(FieldVisit.id == visit_id).first()
    if not visit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Field visit not found.")
    if visit.assigned_user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not assigned to this field visit.")
    if visit.status not in (FieldVisitStatus.PENDING, FieldVisitStatus.IN_PROGRESS):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Cannot start a visit in '{visit.status}' state.")
    if is_mock_location:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Simulated/mock GPS locations are not permitted for field visits.")

    is_eligible, distance, is_acc_ok, msg = validate_proximity(
        user_lat=latitude,
        user_lon=longitude,
        user_accuracy=accuracy_meters,
        loc_lat=visit.latitude,
        loc_lon=visit.longitude,
        allowed_radius=visit.allowed_radius_meters,
    )
    if not is_eligible:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)

    photo_key = await storage_service.save_photo(photo, user_id=current_user.id)
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)

    visit.status = FieldVisitStatus.IN_PROGRESS
    visit.started_at = now_naive
    visit.start_latitude = latitude
    visit.start_longitude = longitude
    visit.start_photo_key = photo_key
    if notes:
        visit.notes = f"{visit.notes}\n[Start]: {notes.strip()}" if visit.notes else f"[Start]: {notes.strip()}"

    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="FIELD_VISIT_STARTED",
            target_type="FieldVisit",
            target_id=str(visit.id),
            details=f"client={visit.client_name}; distance={distance}m",
        )
    )
    db.commit()
    db.refresh(visit)

    create_notification(
        db,
        title=f"Field Visit Started: {visit.client_name}",
        message=f"{current_user.name} arrived at {visit.client_name} ({distance:.0f}m from pin).",
        category="FIELD_VISIT",
        target_role="ADMIN",
        related_type="FieldVisit",
        related_id=str(visit.id),
    )

    return _to_visit_response(visit)


@router.post(
    "/{visit_id}/complete",
    response_model=FieldVisitResponse,
    summary="Complete an in-progress field visit with notes and optional proof photograph",
)
async def complete_field_visit(
    visit_id: int,
    latitude: float = Form(...),
    longitude: float = Form(...),
    notes: Optional[str] = Form(None),
    photo: Optional[UploadFile] = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    visit = db.query(FieldVisit).filter(FieldVisit.id == visit_id).first()
    if not visit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Field visit not found.")
    if visit.assigned_user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not assigned to this field visit.")
    if visit.status == FieldVisitStatus.COMPLETED:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Field visit is already completed.")

    if photo is not None and photo.filename:
        visit.completion_photo_key = await storage_service.save_photo(photo, user_id=current_user.id)

    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    if visit.started_at is None:
        visit.started_at = now_naive
    visit.status = FieldVisitStatus.COMPLETED
    visit.completed_at = now_naive
    visit.end_latitude = latitude
    visit.end_longitude = longitude
    if notes:
        visit.notes = f"{visit.notes}\n[Completion]: {notes.strip()}" if visit.notes else f"[Completion]: {notes.strip()}"

    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="FIELD_VISIT_COMPLETED",
            target_type="FieldVisit",
            target_id=str(visit.id),
        )
    )
    db.commit()
    db.refresh(visit)

    create_notification(
        db,
        title=f"Field Visit Completed: {visit.client_name}",
        message=f"{current_user.name} completed visit '{visit.title}'.",
        category="FIELD_VISIT",
        target_role="ADMIN",
        related_type="FieldVisit",
        related_id=str(visit.id),
    )

    return _to_visit_response(visit)


@router.get(
    "/{visit_id}/photo/{kind}",
    summary="Privately stream field visit photograph (owner or admin only)",
)
def get_field_visit_photo(
    visit_id: int,
    kind: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    visit = db.query(FieldVisit).filter(FieldVisit.id == visit_id).first()
    if not visit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Field visit not found.")
    if visit.assigned_user_id != current_user.id and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access forbidden.")

    key = visit.start_photo_key if kind == "start" else visit.completion_photo_key if kind == "completion" else None
    if not key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photo not available.")

    photo_data = storage_service.get_photo_bytes(key)
    if not photo_data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Photograph file not found on storage.")
    raw_bytes, media_type = photo_data
    return Response(content=raw_bytes, media_type=media_type, headers={"Cache-Control": "private, max-age=3600"})


# --- Admin Field Visit Endpoints ---

@router.get(
    "/admin/all",
    response_model=List[FieldVisitResponse],
    summary="List all field visits across workforce (Admin only)",
)
def admin_list_field_visits(
    status_filter: Optional[FieldVisitStatus] = None,
    user_id: Optional[int] = None,
    scheduled_date: Optional[date] = None,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    query = db.query(FieldVisit)
    if status_filter:
        query = query.filter(FieldVisit.status == status_filter)
    if user_id:
        query = query.filter(FieldVisit.assigned_user_id == user_id)
    if scheduled_date:
        query = query.filter(FieldVisit.scheduled_date == scheduled_date)
    visits = query.order_by(FieldVisit.scheduled_date.desc(), FieldVisit.id.desc()).limit(200).all()
    return [_to_visit_response(v) for v in visits]


@router.post(
    "/admin",
    response_model=FieldVisitResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create and assign a client field visit (Admin only)",
)
def admin_create_field_visit(
    payload: FieldVisitCreateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    emp = db.query(User).filter(User.id == payload.assigned_user_id).first()
    if not emp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Assigned employee not found.")

    visit = FieldVisit(
        title=payload.title.strip(),
        client_name=payload.client_name.strip(),
        address=payload.address.strip() if payload.address else None,
        latitude=payload.latitude,
        longitude=payload.longitude,
        allowed_radius_meters=payload.allowed_radius_meters,
        assigned_user_id=payload.assigned_user_id,
        assigned_by_id=admin.id,
        scheduled_date=payload.scheduled_date,
        status=FieldVisitStatus.PENDING,
        notes=payload.notes.strip() if payload.notes else None,
    )
    db.add(visit)
    db.flush()

    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="FIELD_VISIT_ASSIGNED",
            target_type="FieldVisit",
            target_id=str(visit.id),
            details=f"assigned_to={emp.email}; client={visit.client_name}",
        )
    )
    db.commit()
    db.refresh(visit)

    create_notification(
        db,
        title=f"New Field Visit Assigned: {visit.client_name}",
        message=f"You have been assigned '{visit.title}' for {visit.scheduled_date}.",
        category="FIELD_VISIT",
        recipient_user_id=emp.id,
        target_role=None,
        related_type="FieldVisit",
        related_id=str(visit.id),
    )

    return _to_visit_response(visit)


@router.patch(
    "/admin/{visit_id}",
    response_model=FieldVisitResponse,
    summary="Update field visit details or status (Admin only)",
)
def admin_update_field_visit(
    visit_id: int,
    payload: FieldVisitUpdateRequest,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    visit = db.query(FieldVisit).filter(FieldVisit.id == visit_id).first()
    if not visit:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Field visit not found.")

    for field, val in payload.model_dump(exclude_unset=True).items():
        setattr(visit, field, val)

    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="FIELD_VISIT_UPDATED",
            target_type="FieldVisit",
            target_id=str(visit.id),
        )
    )
    db.commit()
    db.refresh(visit)
    return _to_visit_response(visit)
