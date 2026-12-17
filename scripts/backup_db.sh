#!/bin/bash
# ==============================================================================
# GeoAttend - Automated PostgreSQL Backup Script
# ==============================================================================
# Usage:
#   chmod +x scripts/backup_db.sh
#   ./scripts/backup_db.sh
#
# Can be scheduled via crontab (e.g. daily at 02:00 AM):
#   0 2 * * * /path/to/geoattend/scripts/backup_db.sh >> /var/log/geoattend_backup.log 2>&1
# ==============================================================================

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/geoattend_db_${TIMESTAMP}.sql.gz"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

# Docker container name or database credentials
POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-geoattend-postgres}"
POSTGRES_USER="${POSTGRES_USER:-geoattend}"
POSTGRES_DB="${POSTGRES_DB:-geoattend_db}"

mkdir -p "${BACKUP_DIR}"

echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Starting GeoAttend database backup..."

# Check if running under Docker Compose
if docker ps --format '{{.Names}}' | grep -q "^${POSTGRES_CONTAINER}$"; then
    echo "Dumping from Docker container '${POSTGRES_CONTAINER}'..."
    docker exec "${POSTGRES_CONTAINER}" pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --clean --if-exists | gzip > "${BACKUP_FILE}"
else
    echo "Container not running, attempting direct pg_dump via DATABASE_URL or local socket..."
    pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --clean --if-exists | gzip > "${BACKUP_FILE}"
fi

BACKUP_SIZE=$(du -h "${BACKUP_FILE}" | cut -f1)
echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Backup completed successfully: ${BACKUP_FILE} (${BACKUP_SIZE})"

# Retention policy: remove backups older than RETENTION_DAYS
echo "Applying retention policy: deleting backups older than ${RETENTION_DAYS} days..."
find "${BACKUP_DIR}" -type f -name "geoattend_db_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete

echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Backup workflow finished."
