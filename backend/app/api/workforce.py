from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database import get_db
from app.core.security import decode_access_token
from app.api.deps import get_current_user, get_current_active_admin
from app.models.user import User, UserRole
from app.models.checkin import AttendanceRecord, AttendanceMode, AttendanceStatus
from app.models.workforce import LeaveRequest, LeaveStatus, Notification
from app.models.audit_log import AuditLog
from app.schemas.workforce import (
    LeaveRequestCreate,
    LeaveRequestReview,
    LeaveRequestResponse,
    NotificationResponse,
)
from app.services.realtime import ws_manager, create_notification

router = APIRouter(tags=["Leaves, Notifications & Realtime"])


def _to_leave_response(lr: LeaveRequest) -> LeaveRequestResponse:
    return LeaveRequestResponse(
        id=lr.id,
        user_id=lr.user_id,
        user_name=lr.user.name if lr.user else None,
        user_email=lr.user.email if lr.user else None,
        department=lr.user.department if lr.user else None,
        leave_type=lr.leave_type,
        start_date=lr.start_date,
        end_date=lr.end_date,
        reason=lr.reason,
        status=lr.status,
        reviewed_by=lr.reviewed_by,
        review_notes=lr.review_notes,
        reviewed_at=lr.reviewed_at,
        created_at=lr.created_at,
    )


# --- Leave Management ---

@router.post(
    "/leaves",
    response_model=LeaveRequestResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit an employee leave request",
)
def submit_leave_request(
    payload: LeaveRequestCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.end_date < payload.start_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="End date must be on or after start date.",
        )

    lr = LeaveRequest(
        user_id=current_user.id,
        leave_type=payload.leave_type,
        start_date=payload.start_date,
        end_date=payload.end_date,
        reason=payload.reason.strip(),
        status=LeaveStatus.PENDING,
    )
    db.add(lr)
    db.flush()

    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="LEAVE_REQUESTED",
            target_type="LeaveRequest",
            target_id=str(lr.id),
            details=f"{payload.leave_type.value} {payload.start_date}..{payload.end_date}",
        )
    )
    db.commit()
    db.refresh(lr)

    create_notification(
        db,
        title=f"Leave Request: {current_user.name}",
        message=f"{current_user.name} requested {payload.leave_type.value} leave ({payload.start_date} to {payload.end_date}).",
        category="LEAVE",
        target_role="ADMIN",
        related_type="LeaveRequest",
        related_id=str(lr.id),
    )

    return _to_leave_response(lr)


@router.get(
    "/leaves/me",
    response_model=List[LeaveRequestResponse],
    summary="List authenticated employee's leave requests",
)
def get_my_leaves(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = (
        db.query(LeaveRequest)
        .filter(LeaveRequest.user_id == current_user.id)
        .order_by(LeaveRequest.created_at.desc())
        .limit(50)
        .all()
    )
    return [_to_leave_response(r) for r in rows]


@router.get(
    "/leaves/admin/all",
    response_model=List[LeaveRequestResponse],
    summary="List all employee leave requests (Admin only)",
)
def admin_list_leaves(
    status_filter: Optional[LeaveStatus] = None,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    query = db.query(LeaveRequest)
    if status_filter:
        query = query.filter(LeaveRequest.status == status_filter)
    rows = query.order_by(LeaveRequest.created_at.desc()).limit(200).all()
    return [_to_leave_response(r) for r in rows]


@router.patch(
    "/leaves/admin/{leave_id}/review",
    response_model=LeaveRequestResponse,
    summary="Approve or reject a leave request (Admin only)",
)
def admin_review_leave(
    leave_id: int,
    payload: LeaveRequestReview,
    db: Session = Depends(get_db),
    admin: User = Depends(get_current_active_admin),
):
    lr = db.query(LeaveRequest).filter(LeaveRequest.id == leave_id).first()
    if not lr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Leave request not found.")

    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    lr.status = payload.status
    lr.review_notes = payload.review_notes
    lr.reviewed_by = admin.id
    lr.reviewed_at = now_naive

    # Sync ON_LEAVE AttendanceRecord entries if approved
    if payload.status == LeaveStatus.APPROVED:
        curr_day = lr.start_date
        while curr_day <= lr.end_date:
            existing_rec = (
                db.query(AttendanceRecord)
                .filter(
                    AttendanceRecord.user_id == lr.user_id,
                    AttendanceRecord.work_date == curr_day,
                )
                .first()
            )
            if not existing_rec:
                db.add(
                    AttendanceRecord(
                        user_id=lr.user_id,
                        work_date=curr_day,
                        attendance_mode=AttendanceMode.REMOTE,
                        status=AttendanceStatus.ON_LEAVE,
                        missing_checkout=False,
                    )
                )
            curr_day += timedelta(days=1)

    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="LEAVE_REVIEWED",
            target_type="LeaveRequest",
            target_id=str(lr.id),
            details=f"status={payload.status.value}",
        )
    )
    db.commit()
    db.refresh(lr)

    create_notification(
        db,
        title=f"Leave {payload.status.value}",
        message=f"Your {lr.leave_type.value} leave ({lr.start_date} to {lr.end_date}) was {payload.status.value.lower()}.",
        category="LEAVE",
        recipient_user_id=lr.user_id,
        target_role=None,
        related_type="LeaveRequest",
        related_id=str(lr.id),
    )

    return _to_leave_response(lr)


# --- Notifications ---

@router.get(
    "/notifications",
    response_model=List[NotificationResponse],
    summary="List notifications for the authenticated user or admin role",
)
def list_notifications(
    unread_only: bool = False,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role == UserRole.ADMIN:
        query = db.query(Notification).filter(
            or_(
                Notification.recipient_user_id == current_user.id,
                Notification.target_role == "ADMIN",
            )
        )
    else:
        query = db.query(Notification).filter(Notification.recipient_user_id == current_user.id)

    if unread_only:
        query = query.filter(Notification.is_read == False)

    items = query.order_by(Notification.created_at.desc()).limit(limit).all()
    return [NotificationResponse.model_validate(n) for n in items]


@router.patch(
    "/notifications/{notification_id}/read",
    response_model=NotificationResponse,
    summary="Mark a notification as read",
)
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notif = db.query(Notification).filter(Notification.id == notification_id).first()
    if not notif:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")

    allowed = (notif.recipient_user_id == current_user.id) or (
        current_user.role == UserRole.ADMIN and notif.target_role == "ADMIN"
    )
    if not allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access forbidden.")

    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return NotificationResponse.model_validate(notif)


@router.post(
    "/notifications/read-all",
    status_code=status.HTTP_200_OK,
    summary="Mark all accessible notifications as read",
)
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if current_user.role == UserRole.ADMIN:
        db.query(Notification).filter(
            or_(
                Notification.recipient_user_id == current_user.id,
                Notification.target_role == "ADMIN",
            ),
            Notification.is_read == False,
        ).update({"is_read": True}, synchronize_session=False)
    else:
        db.query(Notification).filter(
            Notification.recipient_user_id == current_user.id,
            Notification.is_read == False,
        ).update({"is_read": True}, synchronize_session=False)
    db.commit()
    return {"message": "All notifications marked as read."}


# --- Real-Time WebSocket Endpoint ---

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: Optional[str] = Query(None)):
    if not token:
        await websocket.close(code=1008)
        return

    payload = decode_access_token(token)
    if not payload or not payload.get("sub"):
        await websocket.close(code=1008)
        return

    user_id = int(payload["sub"])
    role = str(payload.get("role", "USER"))
    await ws_manager.connect(websocket, user_id, role)
    try:
        while True:
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text('{"event":"pong"}')
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket, user_id)
    except Exception:
        ws_manager.disconnect(websocket, user_id)
