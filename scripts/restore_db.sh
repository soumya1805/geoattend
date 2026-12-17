#!/bin/bash
# ==============================================================================
# GeoAttend - PostgreSQL Database Restore Script
# ==============================================================================
# Usage:
#   chmod +x scripts/restore_db.sh
#   ./scripts/restore_db.sh ./backups/geoattend_db_20261023_080000.sql.gz
# ==============================================================================

set -euo pipefail

if [ -z "${1:-}" ]; then
    echo "ERROR: Please specify the backup file to restore."
    echo "Usage: $0 <path_to_backup_file.sql.gz>"
    exit 1
fi

BACKUP_FILE="$1"

if [ ! -f "${BACKUP_FILE}" ]; then
    echo "ERROR: Backup file '${BACKUP_FILE}' not found!"
    exit 1
fi

POSTGRES_CONTAINER="${POSTGRES_CONTAINER:-geoattend-postgres}"
POSTGRES_USER="${POSTGRES_USER:-geoattend}"
POSTGRES_DB="${POSTGRES_DB:-geoattend_db}"

echo "======================================================================"
echo "WARNING: This will restore database '${POSTGRES_DB}' from '${BACKUP_FILE}'."
echo "Any conflicting existing tables/data will be replaced."
echo "======================================================================"
read -p "Are you sure you want to proceed? (y/N): " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "Restore cancelled by user."
    exit 0
fi

echo "Restoring database..."

if [[ "${BACKUP_FILE}" == *.gz ]]; then
    if docker ps --format '{{.Names}}' | grep -q "^${POSTGRES_CONTAINER}$"; then
        gunzip -c "${BACKUP_FILE}" | docker exec -i "${POSTGRES_CONTAINER}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"
    else
        gunzip -c "${BACKUP_FILE}" | psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"
    fi
else
    if docker ps --format '{{.Names}}' | grep -q "^${POSTGRES_CONTAINER}$"; then
        cat "${BACKUP_FILE}" | docker exec -i "${POSTGRES_CONTAINER}" psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"
    else
        cat "${BACKUP_FILE}" | psql -U "${POSTGRES_USER}" -d "${POSTGRES_DB}"
    fi
fi

echo "Database restore completed successfully!"
