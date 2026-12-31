from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.config import settings
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    generate_secure_token,
    hash_token,
)
from app.core.rate_limit import (
    login_rate_limiter,
    register_rate_limiter,
    forgot_password_rate_limiter,
)
from app.api.deps import get_current_user, get_current_user_and_session
from app.models.user import User, UserRole, UserSession, PasswordResetToken
from app.models.audit_log import AuditLog
from app.schemas.user import (
    UserRegisterRequest,
    CompanyRegisterRequest,
    UserLoginRequest,
    TokenResponse,
    UserResponse,
    RefreshTokenRequest,
    ForgotPasswordRequest,
    ResetPasswordRequest,
    UserSessionResponse,
)
from app.services.realtime import create_notification
from app.services.email import send_password_reset_email

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _create_user_session(
    db: Session,
    user: User,
    request: Request,
    device_name: Optional[str] = None,
    device_platform: Optional[str] = None,
) -> tuple[UserSession, str]:
    raw_refresh = generate_secure_token(48)
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    expires_at = now_naive + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    client_ip = request.client.host if request.client else None
    user_agent = (request.headers.get("user-agent") or "")[:250] or None

    session = UserSession(
        user_id=user.id,
        refresh_token_hash=hash_token(raw_refresh),
        device_name=device_name or "Unknown Device",
        device_platform=device_platform or "unknown",
        ip_address=client_ip,
        user_agent=user_agent,
        is_revoked=False,
        last_active_at=now_naive,
        expires_at=expires_at,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session, raw_refresh


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new employee account",
    description="Public registration for mobile users. Always creates a USER role. Never allows self-assigning ADMIN.",
)
def register(
    payload: UserRegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    register_rate_limiter.check_rate_limit(request)
    normalized_email = payload.email.lower().strip()

    existing_user = db.query(User).filter(User.email == normalized_email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address is already registered.",
        )

    hashed_password = hash_password(payload.password)

    new_user = User(
        name=payload.name.strip(),
        email=normalized_email,
        password_hash=hashed_password,
        role=UserRole.USER,
        is_active=True,
        department=payload.department.strip() if payload.department else None,
        phone=payload.phone.strip() if payload.phone else None,
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    session, raw_refresh = _create_user_session(
        db, new_user, request, payload.device_name, payload.device_platform
    )

    access_token = create_access_token(
        subject=new_user.id,
        role=new_user.role.value,
        session_id=session.id,
    )

    db.add(
        AuditLog(
            actor_user_id=new_user.id,
            action="USER_REGISTERED",
            target_type="User",
            target_id=str(new_user.id),
            ip_address=request.client.host if request.client else None,
        )
    )
    db.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        session_id=session.id,
        user=UserResponse.model_validate(new_user),
    )


@router.post(
    "/register-company",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new Company Super Admin account (Free tier)",
    description="Public registration for a new company Super Admin. Free plan initially so the company can add employees and locations right away.",
)
def register_company(
    payload: CompanyRegisterRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    register_rate_limiter.check_rate_limit(request)
    normalized_email = payload.email.lower().strip()

    existing_user = db.query(User).filter(User.email == normalized_email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address is already registered.",
        )

    new_admin = User(
        name=payload.name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role=UserRole.ADMIN,
        company_name=payload.company_name.strip(),
        plan_tier="FREE",
        is_active=True,
        department="Administration",
        phone=payload.phone.strip() if payload.phone else None,
    )

    db.add(new_admin)
    db.commit()
    db.refresh(new_admin)

    session, raw_refresh = _create_user_session(
        db, new_admin, request, payload.device_name, payload.device_platform
    )

    access_token = create_access_token(
        subject=new_admin.id,
        role=new_admin.role.value,
        session_id=session.id,
    )

    db.add(
        AuditLog(
            actor_user_id=new_admin.id,
            action="COMPANY_REGISTERED",
            target_type="User",
            target_id=str(new_admin.id),
            details=f"company={new_admin.company_name}; plan=FREE",
            ip_address=request.client.host if request.client else None,
        )
    )
    db.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        session_id=session.id,
        user=UserResponse.model_validate(new_admin),
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Authenticate user and obtain JWT + refresh token",
    description="Authenticates both mobile employees and web administrators with email and password.",
)
def login(
    payload: UserLoginRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    login_rate_limiter.check_rate_limit(request)
    normalized_email = payload.email.lower().strip()

    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been deactivated. Please contact support or your administrator.",
        )

    session, raw_refresh = _create_user_session(
        db, user, request, payload.device_name, payload.device_platform
    )

    access_token = create_access_token(
        subject=user.id,
        role=user.role.value,
        session_id=session.id,
    )

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="USER_LOGIN",
            target_type="UserSession",
            target_id=str(session.id),
            ip_address=request.client.host if request.client else None,
        )
    )
    db.commit()

    return TokenResponse(
        access_token=access_token,
        refresh_token=raw_refresh,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        session_id=session.id,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/refresh",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Rotate refresh token and obtain fresh access token",
)
def refresh_tokens(
    payload: RefreshTokenRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    token_digest = hash_token(payload.refresh_token)
    session = db.query(UserSession).filter(UserSession.refresh_token_hash == token_digest).first()
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)

    if not session or session.is_revoked or session.expires_at < now_naive:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid, expired, or revoked refresh token.",
        )

    user = db.query(User).filter(User.id == session.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive or unavailable.",
        )

    # Rotate refresh token
    new_raw_refresh = generate_secure_token(48)
    session.refresh_token_hash = hash_token(new_raw_refresh)
    session.last_active_at = now_naive
    session.expires_at = now_naive + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    db.commit()
    db.refresh(session)

    access_token = create_access_token(
        subject=user.id,
        role=user.role.value,
        session_id=session.id,
    )

    return TokenResponse(
        access_token=access_token,
        refresh_token=new_raw_refresh,
        token_type="bearer",
        expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        session_id=session.id,
        user=UserResponse.model_validate(user),
    )


@router.post(
    "/logout",
    status_code=status.HTTP_200_OK,
    summary="Revoke active session",
)
def logout(
    auth_info: tuple[User, Optional[int]] = Depends(get_current_user_and_session),
    db: Session = Depends(get_db),
):
    user, session_id = auth_info
    if session_id is not None:
        session = db.query(UserSession).filter(
            UserSession.id == session_id,
            UserSession.user_id == user.id,
        ).first()
        if session:
            session.is_revoked = True
            db.commit()
    return {"message": "Signed out and session revoked successfully."}


@router.get(
    "/sessions",
    response_model=List[UserSessionResponse],
    summary="List user's registered device sessions",
)
def list_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sessions = (
        db.query(UserSession)
        .filter(UserSession.user_id == current_user.id)
        .order_by(UserSession.last_active_at.desc())
        .limit(20)
        .all()
    )
    return [UserSessionResponse.model_validate(s) for s in sessions]


@router.delete(
    "/sessions/{session_id}",
    status_code=status.HTTP_200_OK,
    summary="Revoke a specific device session",
)
def revoke_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = db.query(UserSession).filter(UserSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    if session.user_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You cannot revoke another user's session.",
        )
    session.is_revoked = True
    db.add(
        AuditLog(
            actor_user_id=current_user.id,
            action="SESSION_REVOKED",
            target_type="UserSession",
            target_id=str(session_id),
        )
    )
    db.commit()
    return {"message": "Session revoked", "session_id": session_id}


@router.post(
    "/forgot-password",
    status_code=status.HTTP_200_OK,
    summary="Request password reset assistance / token",
)
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    forgot_password_rate_limiter.check_rate_limit(request)
    normalized_email = payload.email.lower().strip()
    user = db.query(User).filter(User.email == normalized_email).first()

    response_data = {
        "message": "If an account with that email exists, a password reset request has been logged and an administrator or configured mail service will issue a reset token.",
    }

    if user and user.is_active:
        raw_token = generate_secure_token(32)
        now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
        reset_rec = PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=now_naive + timedelta(minutes=settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES),
        )
        db.add(reset_rec)
        db.add(
            AuditLog(
                actor_user_id=user.id,
                action="PASSWORD_RESET_REQUESTED",
                target_type="User",
                target_id=str(user.id),
                ip_address=request.client.host if request.client else None,
            )
        )
        db.commit()

        base_url = (settings.PUBLIC_BASE_URL or str(request.base_url)).rstrip("/")
        reset_link = f"{base_url}/auth/reset-password-page?token={raw_token}"
        email_sent = send_password_reset_email(user.email, user.name, reset_link)

        create_notification(
            db,
            title="Password Reset Requested",
            message=f"{user.name} ({user.email}) requested password reset ({'email link sent' if email_sent else 'SMTP not configured'}).",
            category="SECURITY",
            target_role="ADMIN",
            related_type="User",
            related_id=str(user.id),
        )

        if settings.ALLOW_DEV_RESET_TOKEN_IN_RESPONSE:
            response_data["reset_token"] = raw_token
            response_data["reset_link"] = reset_link

    return response_data


@router.get(
    "/reset-password-page",
    response_class=HTMLResponse,
    summary="Web page opened from password reset email link",
)
def reset_password_page(token: str = Query(..., min_length=10)):
    safe_token = token.replace('"', "").replace("<", "").replace(">", "")
    return HTMLResponse(
        content=f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>GeoAttend — Reset Password</title>
  <style>
    body {{ font-family: Arial, sans-serif; background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 16px; }}
    .card {{ background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 28px; width: 100%; max-width: 400px; box-shadow: 0 20px 40px rgba(0,0,0,0.4); }}
    h2 {{ margin: 0 0 8px; color: #38bdf8; }}
    p {{ color: #94a3b8; font-size: 13px; margin: 0 0 20px; }}
    label {{ display: block; font-size: 12px; font-weight: bold; color: #cbd5e1; margin-bottom: 6px; }}
    input {{ width: 100%; box-sizing: border-box; padding: 11px 12px; border-radius: 10px; border: 1px solid #334155; background: #0f172a; color: #fff; margin-bottom: 14px; font-size: 14px; }}
    button {{ width: 100%; padding: 12px; border-radius: 10px; border: none; background: #0ea5e9; color: #fff; font-weight: bold; font-size: 14px; cursor: pointer; }}
    .msg {{ margin-top: 14px; font-size: 13px; padding: 10px; border-radius: 8px; display: none; }}
    .ok {{ background: rgba(34,197,94,0.15); color: #4ade80; border: 1px solid #22c55e; }}
    .err {{ background: rgba(239,68,68,0.15); color: #f87171; border: 1px solid #ef4444; }}
  </style>
</head>
<body>
  <div class="card">
    <h2>Reset Your Password</h2>
    <p>Enter a new password for your GeoAttend account.</p>
    <form id="resetForm">
      <label>New Password (min 8 characters)</label>
      <input type="password" id="pwd" minlength="8" required />
      <label>Confirm New Password</label>
      <input type="password" id="cpwd" minlength="8" required />
      <button type="submit">Update Password</button>
    </form>
    <div id="msg" class="msg"></div>
  </div>
  <script>
    document.getElementById('resetForm').addEventListener('submit', async (e) => {{
      e.preventDefault();
      const msg = document.getElementById('msg');
      const new_password = document.getElementById('pwd').value;
      const confirm_password = document.getElementById('cpwd').value;
      msg.style.display = 'none';
      try {{
        const res = await fetch('/auth/reset-password', {{
          method: 'POST',
          headers: {{ 'Content-Type': 'application/json' }},
          body: JSON.stringify({{ token: "{safe_token}", new_password, confirm_password }})
        }});
        const data = await res.json();
        msg.style.display = 'block';
        if (res.ok) {{
          msg.className = 'msg ok';
          msg.textContent = data.message || 'Password updated! You can now sign in on the mobile app.';
        }} else {{
          msg.className = 'msg err';
          msg.textContent = data.detail || 'Could not reset password.';
        }}
      }} catch (err) {{
        msg.style.display = 'block';
        msg.className = 'msg err';
        msg.textContent = 'Network error. Please try again.';
      }}
    }});
  </script>
</body>
</html>"""
    )


@router.post(
    "/reset-password",
    status_code=status.HTTP_200_OK,
    summary="Complete password reset using valid reset token",
)
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    db: Session = Depends(get_db),
):
    now_naive = datetime.now(timezone.utc).replace(tzinfo=None)
    token_rec = (
        db.query(PasswordResetToken)
        .filter(PasswordResetToken.token_hash == hash_token(payload.token))
        .first()
    )

    if not token_rec or token_rec.used_at is not None or token_rec.expires_at < now_naive:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid or expired password reset token.",
        )

    user = db.query(User).filter(User.id == token_rec.user_id).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Account unavailable.")

    user.password_hash = hash_password(payload.new_password)
    token_rec.used_at = now_naive

    # Revoke all existing sessions after password reset
    db.query(UserSession).filter(UserSession.user_id == user.id).update({"is_revoked": True})

    db.add(
        AuditLog(
            actor_user_id=user.id,
            action="PASSWORD_RESET_COMPLETED",
            target_type="User",
            target_id=str(user.id),
            ip_address=request.client.host if request.client else None,
        )
    )
    db.commit()
    return {"message": "Password updated successfully. All active sessions have been signed out."}
