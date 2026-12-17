import os
from typing import List, Optional
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    PROJECT_NAME: str = "GeoAttend"
    VERSION: str = "2.0.0"
    API_V1_STR: str = ""

    # Security & JWT
    SECRET_KEY: str = "change-this-to-a-very-secure-random-secret-key-in-production-12345678"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    REFRESH_TOKEN_EXPIRE_DAYS: int = 30
    PASSWORD_RESET_TOKEN_EXPIRE_MINUTES: int = 30
    ALLOW_DEV_RESET_TOKEN_IN_RESPONSE: bool = False

    # Database
    # Default to sqlite local file for instant dev/testing, easily overridden by DATABASE_URL in .env
    DATABASE_URL: str = "sqlite:///./geoattend.db"

    # CORS
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:8081",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "http://127.0.0.1:8081",
        "*",
    ]

    # Geofence, GPS Anomaly & Attendance Rules
    MAX_ACCURACY_THRESHOLD_METERS: float = 100.0
    MAX_TIME_SKEW_SECONDS: int = 300
    MAX_UPLOAD_SIZE_BYTES: int = 10 * 1024 * 1024  # 10 MB
    MAX_TRAVEL_SPEED_MPS: float = 120.0  # ~432 km/h impossible travel speed check
    DEFAULT_SHIFT_START: str = "09:00"
    DEFAULT_SHIFT_END: str = "18:00"
    DEFAULT_GRACE_MINUTES: int = 15

    # Face Verification Thresholds
    FACE_MATCH_THRESHOLD: float = 0.72
    FACE_LOW_CONFIDENCE_THRESHOLD: float = 0.55

    # Storage Settings
    STORAGE_BACKEND: str = "local"  # "local" or "s3"
    LOCAL_STORAGE_DIR: str = "./uploads"
    S3_BUCKET_NAME: Optional[str] = None
    S3_REGION: Optional[str] = "us-east-1"
    S3_ENDPOINT_URL: Optional[str] = None
    S3_ACCESS_KEY: Optional[str] = None
    S3_SECRET_KEY: Optional[str] = None
    SIGNED_URL_EXPIRE_SECONDS: int = 3600

    # Push Notifications (optional FCM Server Key)
    FCM_SERVER_KEY: Optional[str] = None

    # Email / SMTP Settings (for Forgot Password clickable reset links)
    PUBLIC_BASE_URL: str = "http://localhost:8008"
    SMTP_HOST: Optional[str] = None
    SMTP_PORT: int = 587
    SMTP_USER: Optional[str] = None
    SMTP_PASSWORD: Optional[str] = None
    SMTP_FROM_EMAIL: Optional[str] = None
    SMTP_USE_TLS: bool = True

    model_config = SettingsConfigDict(
        env_file=".env",
        case_sensitive=True,
        extra="ignore",
    )


settings = Settings()
