#!/bin/sh
set -e

echo "[GeoAttend] Starting container entrypoint..."

# Wait for PostgreSQL if DATABASE_URL starts with postgresql:// or postgres://
if echo "$DATABASE_URL" | grep -q "postgres"; then
    echo "[GeoAttend] PostgreSQL database detected. Waiting for database connection..."
    python << 'EOF'
import os
import sys
import time
from urllib.parse import urlparse
import psycopg2

db_url = os.environ.get("DATABASE_URL")
if not db_url:
    sys.exit(0)

# Replace postgresql+psycopg2:// if present for standard psycopg2 connection
if db_url.startswith("postgresql+psycopg2://"):
    db_url = db_url.replace("postgresql+psycopg2://", "postgresql://", 1)

max_attempts = 30
attempt = 0

while attempt < max_attempts:
    try:
        conn = psycopg2.connect(db_url)
        conn.close()
        print("[GeoAttend] Database connection established successfully.")
        sys.exit(0)
    except Exception as e:
        attempt += 1
        print(f"[GeoAttend] Database not ready yet (attempt {attempt}/{max_attempts}): {e}")
        time.sleep(2)

print("[GeoAttend] ERROR: Could not connect to database after 30 attempts.")
sys.exit(1)
EOF
fi

# Run database migrations
echo "[GeoAttend] Applying Alembic database migrations..."
alembic upgrade head
echo "[GeoAttend] Migrations applied successfully."

# Start backend application
if [ "$ENVIRONMENT" = "development" ]; then
    echo "[GeoAttend] Starting Uvicorn in development mode with reload..."
    exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
else
    echo "[GeoAttend] Starting Gunicorn with Uvicorn workers in production mode..."
    exec gunicorn app.main:app -c gunicorn.conf.py
fi
