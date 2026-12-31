from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.config import settings
from app.database import Base, engine
import app.models  # ensure models are registered


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Initialize DB tables (for development/testing convenience)
    Base.metadata.create_all(bind=engine)
    # Ensure new columns exist on existing databases (Postgres & SQLite safe)
    alter_statements = [
        "ALTER TABLE user_location_assignments ADD COLUMN IF NOT EXISTS start_date DATE",
        "ALTER TABLE user_location_assignments ADD COLUMN IF NOT EXISTS end_date DATE",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS company_name VARCHAR(160)",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS plan_tier VARCHAR(40) DEFAULT 'FREE' NOT NULL",
        "ALTER TABLE users ADD COLUMN company_name VARCHAR(160)",
        "ALTER TABLE users ADD COLUMN plan_tier VARCHAR(40) DEFAULT 'FREE'",
    ]
    for stmt in alter_statements:
        try:
            with engine.begin() as conn:
                conn.execute(text(stmt))
        except Exception:
            pass
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="GeoAttend — Smart Workforce Attendance & Location Intelligence Platform API",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

# Configure Cross-Origin Resource Sharing (CORS)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from app.api.auth import router as auth_router
from app.api.users import router as users_router
from app.api.admin import router as admin_router
from app.api.locations import router as locations_router
from app.api.checkins import router as checkins_router
from app.api.tracking import router as tracking_router
from app.api.field_visits import router as field_visits_router
from app.api.workforce import router as workforce_router

app.include_router(auth_router)
app.include_router(users_router)
app.include_router(admin_router)
app.include_router(locations_router)
app.include_router(checkins_router)
app.include_router(tracking_router)
app.include_router(field_visits_router)
app.include_router(workforce_router)


@app.get("/", tags=["Root"])
def root():
    return {
        "app": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "status": "online",
        "docs": "/docs",
    }


@app.get("/health", tags=["Health"])
def health_check():
    return {
        "status": "healthy",
        "database": "connected",
        "version": settings.VERSION,
    }
