from datetime import datetime, timezone
import json
import os
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session

from app.database import get_db
from app.api.deps import get_current_user
from app.core.security import hash_password, verify_password
from app.models.user import User, UserSession
from app.models.audit_log import AuditLog
from app.models.workforce import FaceVerificationRecord
from app.schemas.user import UserResponse, UserProfileUpdateRequest, ChangePasswordRequest
from app.schemas.workforce import FaceProfileStatusResponse
from app.services.storage import storage_service
from app.services.face import face_service

router = APIRouter(prefix="/users", tags=["Users"])


@router.get(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Get current authenticated user profile",
    description="Returns the profile information for the authenticated user based on the provided Bearer token.",
)
def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.patch(
    "/me",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Update authenticated user's profile details",
)
def update_my_profile(
    payload: UserProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.name is not None:
        current_user.name = payload.name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip() or None

    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="USER_PROFILE_UPDATED",
            target_type="User",
            target_id=str(current_user.id),
        )
    )
    db.commit()
    db.refresh(current_user)
    return UserResponse.model_validate(current_user)


@router.post(
    "/me/change-password",
    status_code=status.HTTP_200_OK,
    summary="Change password while authenticated",
)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )

    current_user.password_hash = hash_password(payload.new_password)
    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="USER_CHANGED_PASSWORD",
            target_type="User",
            target_id=str(current_user.id),
        )
    )
    db.commit()
    return {"message": "Password changed successfully."}


# --- Optional Biometric Face Reference Management (with Consent) ---

@router.get(
    "/me/face-reference",
    response_model=FaceProfileStatusResponse,
    summary="Get face verification enrollment and consent status",
)
def get_face_reference_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    count = (
        db.query(FaceVerificationRecord)
        .filter(FaceVerificationRecord.user_id == current_user.id)
        .count()
    )
    has_ref = bool(current_user.face_reference_photo_key)
    return FaceProfileStatusResponse(
        face_consent_given=current_user.face_consent_given,
        face_consent_at=current_user.face_consent_at,
        has_reference_photo=has_ref,
        reference_photo_url="/users/me/face-reference/photo" if has_ref else None,
        recent_verifications_count=count,
    )


@router.post(
    "/me/face-reference",
    response_model=FaceProfileStatusResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Enroll or update reference face photograph with explicit consent",
)
async def enroll_face_reference(
    consent_given: bool = Form(...),
    photo: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not consent_given:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit biometric consent is required before storing a reference face photograph.",
        )

    file_bytes = await photo.read()
    storage_service.validate_and_process_image(file_bytes, photo.filename or "reference.jpg")

    embedding, liveness_score, liveness_passed, quality_notes = face_service.extract_embedding_and_quality(file_bytes)
    if not liveness_passed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reference photo quality is too low (blurry or uniform). Please capture a clear, well-lit front-facing photo.",
        )

    # Reset stream and store privately
    await photo.seek(0)
    if current_user.face_reference_photo_key:
        storage_service.delete_photo(current_user.face_reference_photo_key)

    photo_key = await storage_service.save_photo(photo, user_id=current_user.id)
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)

    current_user.face_consent_given = True
    current_user.face_consent_at = now_naive
    current_user.face_reference_photo_key = photo_key
    current_user.face_embedding_json = json.dumps(embedding)

    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="FACE_REFERENCE_ENROLLED",
            target_type="User",
            target_id=str(current_user.id),
            details=f"quality_score={liveness_score}; notes={' | '.join(quality_notes)}",
        )
    )
    db.commit()
    db.refresh(current_user)

    count = (
        db.query(FaceVerificationRecord)
        .filter(FaceVerificationRecord.user_id == current_user.id)
        .count()
    )
    return FaceProfileStatusResponse(
        face_consent_given=True,
        face_consent_at=current_user.face_consent_at,
        has_reference_photo=True,
        reference_photo_url="/users/me/face-reference/photo",
        recent_verifications_count=count,
    )


@router.get(
    "/me/face-reference/photo",
    summary="Privately stream authenticated user's own reference face photograph",
)
def get_my_face_reference_photo(current_user: User = Depends(get_current_user)):
    if not current_user.face_reference_photo_key:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No reference face photo enrolled.")

    photo_data = storage_service.get_photo_bytes(current_user.face_reference_photo_key)
    if not photo_data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reference photo not found on storage.")
    raw_bytes, media_type = photo_data
    return Response(
        content=raw_bytes,
        media_type=media_type,
        headers={"Cache-Control": "private, max-age=3600"},
    )


@router.delete(
    "/me/face-reference",
    status_code=status.HTTP_200_OK,
    summary="Revoke biometric consent and permanently delete reference face data",
)
def delete_face_reference(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if current_user.face_reference_photo_key:
        storage_service.delete_photo(current_user.face_reference_photo_key)

    current_user.face_consent_given = False
    current_user.face_consent_at = None
    current_user.face_reference_photo_key = None
    current_user.face_embedding_json = None

    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="FACE_REFERENCE_DELETED",
            target_type="User",
            target_id=str(current_user.id),
        )
    )
    db.commit()
    return {"message": "Biometric consent revoked and face reference data removed."}
