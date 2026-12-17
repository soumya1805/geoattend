# GeoAttend Production Deployment & Android EAS Build Guide

Comprehensive step-by-step production deployment manual for the **GeoAttend** Attendance Verification System.

---

## Table of Contents
1. [Architecture Overview](#1-architecture-overview)
2. [Server Requirements & DNS Setup](#2-server-requirements--dns-setup)
3. [Option A: Docker Compose Deployment (Recommended for VPS)](#3-option-a-docker-compose-deployment)
4. [Option B: Managed Cloud Deployment (AWS / Cloudflare / Supabase)](#4-option-b-managed-cloud-deployment)
5. [Private Photo Storage Configuration (AWS S3 / Cloudflare R2)](#5-private-photo-storage-configuration)
6. [Nginx Reverse Proxy & Let's Encrypt SSL](#6-nginx-reverse-proxy--lets-encrypt-ssl)
7. [Android Mobile App: EAS Build & Play Store](#7-android-mobile-app-eas-build--play-store)
8. [Database Backup, Restore & Maintenance](#8-database-backup-restore--maintenance)
9. [Production Health Checks & Monitoring](#9-production-health-checks--monitoring)

---

## 1. Architecture Overview

```
                      +-----------------------------+
                      |   Mobile App (Android)      |
                      |   React Native / Expo       |
                      +--------------+--------------+
                                     |
                                     | HTTPS / TLS 1.3
                                     v
                      +-----------------------------+
                      |    Nginx Reverse Proxy      |
                      |  SSL Termination + Limiter  |
                      +--------------+--------------+
                                     |
               +---------------------+---------------------+
               |                                           |
               v                                           v
+-----------------------------+             +-----------------------------+
|    Admin Web Dashboard      |             |     FastAPI Backend API     |
|   React + Vite (Nginx SPA)  |             |    Gunicorn + Uvicorn       |
+-----------------------------+             +--------------+--------------+
                                                           |
                                      +--------------------+--------------------+
                                      |                                         |
                                      v                                         v
                       +-----------------------------+           +-----------------------------+
                       |    PostgreSQL 16 Database   |           |    Private Photo Storage    |
                       | Users, Locations, Checkins  |           | (Encrypted S3 / Local Vol)  |
                       +-----------------------------+           +-----------------------------+
```

---

## 2. Server Requirements & DNS Setup

### Recommended Server Sizing
* **VPS Provider**: Hetzner, DigitalOcean, AWS EC2, or Linode
* **CPU**: 2 vCPUs minimum
* **RAM**: 2 GB (4 GB recommended for concurrent image processing and Docker builds)
* **Disk**: 40 GB NVMe / SSD
* **OS**: Ubuntu 22.04 LTS or Ubuntu 24.04 LTS

### DNS Records
Point the following DNS `A` records to your server's public IP address (`203.0.113.10`):
* `api.yourdomain.com` -> `203.0.113.10` (Backend API)
* `admin.yourdomain.com` -> `203.0.113.10` (Admin Web Dashboard)

---

## 3. Option A: Docker Compose Deployment

### Step 3.1: Install Docker and Docker Compose on Server
```bash
# Update Ubuntu packages
sudo apt update && sudo apt upgrade -y

# Install Docker prerequisites
sudo apt install -y ca-certificates curl gnupg lsb-release

# Add Docker's official GPG key & repository
sudo mkdir -p /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Install Docker engine and Compose plugin
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Verify installation
docker --version
docker compose version
```

### Step 3.2: Configure Firewall (UFW)
```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP (Certbot challenge & redirect)
sudo ufw allow 443/tcp   # HTTPS
sudo ufw enable
```

### Step 3.3: Clone Repository & Setup Environment
```bash
# Clone the repository
git clone https://github.com/your-org/geoattend.git /opt/geoattend
cd /opt/geoattend

# Copy and edit production environment files
cp backend/.env.production.example backend/.env
cp admin-dashboard/.env.production.example admin-dashboard/.env
```

### Step 3.4: Generate Cryptographic Secret Key
Generate a secure 64-character random key for JWT signing:
```bash
python3 -c "import secrets; print(secrets.token_hex(32))"
```
Paste this value into `backend/.env` under `SECRET_KEY`.

### Step 3.5: Launch Docker Services
```bash
cd /opt/geoattend
docker compose up -d --build
```

Verify all 3 containers are healthy and running:
```bash
docker compose ps
```
The entrypoint script automatically applies all Alembic database migrations (`alembic upgrade head`) before booting Gunicorn.

### Step 3.6: Seed Initial Superadmin Account
Run the interactive CLI utility inside the backend container:
```bash
docker compose exec backend python app/scripts/create_admin.py \
  --email "admin@yourdomain.com" \
  --name "System Administrator" \
  --password "YourSecureSuperAdminPassword123!"
```

---

## 4. Option B: Managed Cloud Deployment

If deploying to managed serverless or PaaS environments:

| Component | Recommended Services | Key Configuration |
|---|---|---|
| **Database** | Supabase, Neon, AWS RDS PostgreSQL | PostgreSQL 15+, SSL mode required (`?sslmode=require`) |
| **Backend API** | AWS ECS / App Runner, Render, Railway | Set `DATABASE_URL`, `SECRET_KEY`, and `STORAGE_BACKEND=s3` |
| **Admin Dashboard** | Cloudflare Pages, Vercel, Netlify | Set `VITE_API_BASE_URL=https://api.yourdomain.com` in build environment |
| **Photo Storage** | AWS S3, Cloudflare R2 | Private bucket, IAM credentials with `PutObject` and `GetObject` |

---

## 5. Private Photo Storage Configuration

GeoAttend enforces strict privacy for verification photos. Photos must **NEVER** be publicly accessible via static URLs.

### Using AWS S3
1. Create a new S3 bucket named `geoattend-private-photos`.
2. Enable **"Block all public access"** (All 4 settings ON).
3. Enable default server-side encryption with AWS KMS or Amazon S3-managed keys (SSE-S3).
4. Create an IAM user with programmatic access and attach this least-privilege policy:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "GeoAttendS3Access",
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject"
      ],
      "Resource": "arn:aws:s3:::geoattend-private-photos/*"
    }
  ]
}
```
5. Set the environment variables in `backend/.env`:
```env
STORAGE_BACKEND="s3"
S3_BUCKET_NAME="geoattend-private-photos"
S3_REGION="us-east-1"
S3_ACCESS_KEY="AKIA..."
S3_SECRET_KEY="secret..."
SIGNED_URL_EXPIRE_SECONDS=3600
```

### Using Cloudflare R2 (S3-Compatible, Zero Egress Fees)
Cloudflare R2 provides S3-compatible object storage without data transfer charges:
```env
STORAGE_BACKEND="s3"
S3_BUCKET_NAME="geoattend-photos"
S3_ENDPOINT_URL="https://<account_id>.r2.cloudflarestorage.com"
S3_ACCESS_KEY="<r2_access_key_id>"
S3_SECRET_KEY="<r2_secret_access_key>"
S3_REGION="auto"
```

---

## 6. Nginx Reverse Proxy & Let's Encrypt SSL

### Step 6.1: Install Certbot
```bash
sudo apt install -y certbot python3-certbot-nginx
```

### Step 6.2: Obtain Free SSL Certificates
```bash
sudo certbot certonly --standalone \
  -d api.yourdomain.com \
  -d admin.yourdomain.com \
  --email admin@yourdomain.com \
  --agree-tos \
  --non-interactive
```

### Step 6.3: Deploy Nginx Gateway
Copy the template from `nginx/nginx.conf` to `/etc/nginx/nginx.conf`:
```bash
sudo cp /opt/geoattend/nginx/nginx.conf /etc/nginx/nginx.conf
sudo sed -i 's/yourdomain.com/your-actual-domain.com/g' /etc/nginx/nginx.conf
sudo nginx -t
sudo systemctl restart nginx
```

### Step 6.4: Auto-Renewal Verification
Certbot automatically installs a systemd timer for renewal:
```bash
sudo systemctl status certbot.timer
sudo certbot renew --dry-run
```

---

## 7. Android Mobile App: EAS Build & Play Store

GeoAttend uses **Expo Application Services (EAS)** for reproducible, cloud-based Android builds.

### Step 7.1: Install EAS CLI and Authenticate
On your local machine:
```bash
npm install -g eas-cli
eas login
```

### Step 7.2: Link Expo Project
Navigate to the mobile app directory:
```bash
cd mobile-app
eas project:init
```

### Step 7.3: Build Profiles Overview (`eas.json`)
The included `eas.json` defines 3 build channels:
* **`development`**: Builds an APK with the Expo Dev Client enabled for live debugging.
* **`preview`**: Produces a standalone, installable `.apk` file that can be distributed directly to testers or sideloaded onto Android devices without Google Play.
* **`production`**: Produces an optimized `.aab` (Android App Bundle) signed with a release keystore for submission to the Google Play Console.

### Step 7.4: Build Installable Android APK (Preview / Testing)
To build an APK for direct installation on physical Android phones:
```bash
eas build --platform android --profile preview
```
1. EAS will ask: *"Would you like to generate a new Android Keystore?"* -> Answer **Yes** (EAS securely manages keys in Expo Cloud).
2. Wait for cloud compilation to finish (~8-12 minutes).
3. EAS will provide a direct download link and QR code to download and install `geoattend.apk`.

### Step 7.5: Build Production Android App Bundle (.aab)
For submitting to the Google Play Store:
```bash
eas build --platform android --profile production
```
Download the resulting `.aab` file from your Expo dashboard or the terminal link.

### Step 7.6: Google Play Console Submission Requirements
When publishing GeoAttend on Google Play Console:
1. **App Content -> Location Permissions**:
   - GeoAttend uses `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION` **only while the app is active in the foreground**.
   - Select: *"Does your app access location in the background?"* -> **No**.
   - Purpose: Physical attendance verification at designated workplace coordinates.
2. **App Content -> Camera Permissions**:
   - Purpose: In-app face photograph capture for attendance identity verification.
3. **Data Safety Section**:
   - Data collected: Approximate & precise location (used for functionality, not linked to 3rd-party advertising).
   - Photos & Videos: Captured user photos (used for account/attendance verification).
   - Data encryption: All data encrypted in transit via HTTPS/TLS.
   - Deletion mechanism: Admin interface provides user and check-in record management.

---

## 8. Database Backup, Restore & Maintenance

### Automated Daily Backups
The project includes `scripts/backup_db.sh` with automated 30-day retention cleanup.

Configure a daily cron job to run every night at 2:00 AM:
```bash
sudo crontab -e
```
Add the following line:
```cron
0 2 * * * /opt/geoattend/scripts/backup_db.sh >> /var/log/geoattend_backup.log 2>&1
```

### Manual Backup
```bash
chmod +x scripts/backup_db.sh
./scripts/backup_db.sh
```
This produces a compressed gzip archive: `./backups/geoattend_db_YYYYMMDD_HHMMSS.sql.gz`.

### Database Restoration
To restore a backup archive:
```bash
chmod +x scripts/restore_db.sh
./scripts/restore_db.sh ./backups/geoattend_db_20261023_020000.sql.gz
```

### For Windows Docker Desktop Users
Execute the PowerShell backup script:
```powershell
.\scripts\backup_db.ps1
```

---

## 9. Production Health Checks & Monitoring

### Health Endpoint
The backend includes a dedicated health check endpoint:
```bash
curl -i https://api.yourdomain.com/health
```
Response:
```json
{
  "status": "ok",
  "project": "GeoAttend",
  "version": "1.0.0"
}
```

### Container Status & Resource Usage
```bash
# View container resource stats (CPU, RAM, Network I/O)
docker stats --no-stream

# View live backend application logs
docker compose logs -f --tail=100 backend

# View live admin dashboard logs
docker compose logs -f --tail=100 admin-dashboard
```

### Common Troubleshooting Checklist
* **CORS Errors in Admin Dashboard**: Ensure the dashboard domain (`https://admin.yourdomain.com`) is present in `ALLOWED_ORIGINS` inside `backend/.env`.
* **Database Connection Failed**: Verify PostgreSQL is healthy (`docker compose ps`) and `DATABASE_URL` matches the credentials in `backend/.env`.
* **Photo Upload Fails with 413**: Check that Nginx has `client_max_body_size 15M;` configured.
* **Location Permission Denied in Mobile App**: Ensure Android location services (GPS) are turned ON and the user has granted foreground location permissions.
