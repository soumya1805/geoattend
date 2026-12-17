# ==============================================================================
# GeoAttend - Automated PostgreSQL Backup Script (PowerShell for Windows)
# ==============================================================================
# Usage:
#   .\scripts\backup_db.ps1
# ==============================================================================

param (
    [string]$BackupDir = ".\backups",
    [string]$PostgresContainer = "geoattend-postgres",
    [string]$PostgresUser = "geoattend",
    [string]$PostgresDb = "geoattend_db",
    [int]$RetentionDays = 30
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null
}

$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$BackupFile = Join-Path $BackupDir "geoattend_db_$Timestamp.sql"

Write-Host "[$((Get-Date).ToString('u'))] Starting GeoAttend database backup..." -ForegroundColor Cyan

# Execute pg_dump inside running Docker container
docker exec $PostgresContainer pg_dump -U $PostgresUser -d $PostgresDb --clean --if-exists > $BackupFile

if (Test-Path $BackupFile) {
    $FileSize = (Get-Item $BackupFile).Length / 1MB
    Write-Host "[$((Get-Date).ToString('u'))] Backup completed: $BackupFile ($([math]::Round($FileSize, 2)) MB)" -ForegroundColor Green
} else {
    Write-Error "Backup file was not created. Verify Docker container is running."
}

# Retention cleanup
$CutoffDate = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "geoattend_db_*.sql" | Where-Object { $_.LastWriteTime -lt $CutoffDate } | ForEach-Object {
    Write-Host "Deleting old backup: $($_.Name)" -ForegroundColor Yellow
    Remove-Item $_.FullName -Force
}

Write-Host "Backup workflow completed." -ForegroundColor Cyan
