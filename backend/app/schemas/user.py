from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, field_validator, ConfigDict
from app.models.user import UserRole


class UserRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100, description="User full name")
    email: EmailStr = Field(..., description="Valid work/personal email address")
    password: str = Field(..., min_length=8, max_length=128, description="Password with minimum 8 characters")
    confirm_password: str = Field(..., description="Confirmation password matching password field")
    consent_privacy_policy: bool = Field(..., description="Explicit user consent to privacy and location policy")
    department: Optional[str] = Field(None, max_length=100)
    phone: Optional[str] = Field(None, max_length=30)
    device_name: Optional[str] = Field(None, max_length=120)
    device_platform: Optional[str] = Field(None, max_length=40)

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, v: str, info):
        if "password" in info.data and v != info.data["password"]:
            raise ValueError("Passwords do not match")
        return v

    @field_validator("consent_privacy_policy")
    @classmethod
    def consent_required(cls, v: bool):
        if not v:
            raise ValueError("You must agree to the privacy and location policy to register")
        return v


class CompanyRegisterRequest(BaseModel):
    company_name: str = Field(..., min_length=2, max_length=160, description="Company or organization name")
    name: str = Field(..., min_length=2, max_length=100, description="Super Admin full name")
    email: EmailStr = Field(..., description="Super Admin work email address")
    password: str = Field(..., min_length=8, max_length=128, description="Password with minimum 8 characters")
    confirm_password: str = Field(..., description="Confirmation password matching password field")
    consent_privacy_policy: bool = Field(True, description="Consent to privacy and location policy")
    phone: Optional[str] = Field(None, max_length=30)
    device_name: Optional[str] = Field(None, max_length=120)
    device_platform: Optional[str] = Field(None, max_length=40)

    @field_validator("confirm_password")
    @classmethod
    def passwords_match(cls, v: str, info):
        if "password" in info.data and v != info.data["password"]:
            raise ValueError("Passwords do not match")
        return v


class UserLoginRequest(BaseModel):
    email: EmailStr = Field(..., description="Registered email address")
    password: str = Field(..., min_length=1, description="Account password")
    device_name: Optional[str] = Field(None, max_length=120)
    device_platform: Optional[str] = Field(None, max_length=40)


class UserProfileUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    phone: Optional[str] = Field(None, max_length=30)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("confirm_password")
    @classmethod
    def new_passwords_match(cls, v: str, info):
        if "new_password" in info.data and v != info.data["new_password"]:
            raise ValueError("New passwords do not match")
        return v


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=10)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("confirm_password")
    @classmethod
    def reset_passwords_match(cls, v: str, info):
        if "new_password" in info.data and v != info.data["new_password"]:
            raise ValueError("Passwords do not match")
        return v


class RefreshTokenRequest(BaseModel):
    refresh_token: str = Field(..., min_length=10)


class AdminUserCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    role: UserRole = UserRole.USER
    department: Optional[str] = Field(None, max_length=100)
    phone: Optional[str] = Field(None, max_length=30)
    shift_start_time: str = Field("09:00", pattern=r"^\d{2}:\d{2}$")
    shift_end_time: str = Field("18:00", pattern=r"^\d{2}:\d{2}$")
    grace_period_minutes: int = Field(15, ge=0, le=120)
    allowed_attendance_modes: str = Field("OFFICE,FIELD,REMOTE", max_length=60)
    is_active: bool = True


class AdminUserUpdateRequest(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None
    department: Optional[str] = Field(None, max_length=100)
    phone: Optional[str] = Field(None, max_length=30)
    shift_start_time: Optional[str] = Field(None, pattern=r"^\d{2}:\d{2}$")
    shift_end_time: Optional[str] = Field(None, pattern=r"^\d{2}:\d{2}$")
    grace_period_minutes: Optional[int] = Field(None, ge=0, le=120)
    allowed_attendance_modes: Optional[str] = Field(None, max_length=60)
    reset_password: Optional[str] = Field(None, min_length=8, max_length=128)


class UserResponse(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: UserRole
    company_name: Optional[str] = None
    plan_tier: str = "FREE"
    is_active: bool
    department: Optional[str] = None
    phone: Optional[str] = None
    shift_start_time: str = "09:00"
    shift_end_time: str = "18:00"
    grace_period_minutes: int = 15
    allowed_attendance_modes: str = "OFFICE,FIELD,REMOTE"
    face_consent_given: bool = False
    has_face_reference: bool = False
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @classmethod
    def model_validate(cls, obj, *args, **kwargs):
        instance = super().model_validate(obj, *args, **kwargs)
        if hasattr(obj, "face_reference_photo_key"):
            instance.has_face_reference = bool(getattr(obj, "face_reference_photo_key", None))
        return instance


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: Optional[str] = None
    token_type: str = "bearer"
    expires_in: int
    session_id: Optional[int] = None
    user: UserResponse


class UserSessionResponse(BaseModel):
    id: int
    device_name: Optional[str] = None
    device_platform: Optional[str] = None
    ip_address: Optional[str] = None
    is_revoked: bool
    last_active_at: datetime
    expires_at: datetime
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TokenPayload(BaseModel):
    sub: str
    role: str
    iat: int
    exp: int
    sid: Optional[int] = None
