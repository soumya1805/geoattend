# GeoAttend: Location-Based Attendance & Identity Verification System

**GeoAttend** is a production-grade, enterprise-ready attendance verification system combining authoritative GPS geofencing, in-app camera face capture, and a role-based admin management dashboard.

---

## Key Features

* **GPS Geofence Verification**: Accurate Haversine distance calculation validating physical presence within an administrator-configured radius (e.g. 100m) of assigned office or job-site coordinates.
* **Camera Identity Verification**: In-app camera interface with an interactive oval guide for real-time face photo capture during check-in.
* **Private Photo Storage**: Attendance photos are encrypted and stored privately (AWS S3, Cloudflare R2, or local volume) with strictly authenticated streaming and signed access tokens to prevent IDOR vulnerabilities.
* **Anti-Spoofing & Security**: Sliding-window rate limiting on authentication routes, client accuracy thresholds, timestamp skew checks, cooldown windows against duplicate check-ins, and tamper-resistant JWT sessions.
* **Modern Admin Dashboard**: Built with React, TypeScript, and Tailwind CSS. Features real-time attendance review, private photo inspection with zoom modals, location management with user assignments, and CSV exports.
* **Cross-Platform Mobile App**: Built with Expo SDK 51 and React Native for Android and iOS with native camera, GPS location, and secure hardware keychain token persistence.
* **Cloud & Container Ready**: Full Docker Compose orchestration, multi-stage Dockerfiles, Nginx reverse proxy templates, automated PostgreSQL backups, and Expo EAS Build profiles for Android APK/AAB distribution.

---

## Monorepo Architecture

```
geoattend/
├── backend/                  # FastAPI 0.110+ API & SQLAlchemy 2.0 ORM
│   ├── app/
│   │   ├── api/              # REST routes: auth, users, admin, locations, checkins
│   │   ├── core/             # Security, JWT tokens, rate limiting
│   │   ├── models/           # SQLAlchemy database models
│   │   ├── schemas/          # Pydantic v2 validation schemas
│   │   ├── services/         # Haversine geofencing & S3/local photo storage
│   │   └── scripts/          # CLI utilities (create_admin.py)
│   ├── tests/                # 38 passing pytest unit & security audit tests
│   ├── Dockerfile            # Multi-stage production container
│   ├── gunicorn.conf.py      # Production ASGI process manager
│   ├── entrypoint.sh         # Migration & database startup script
│   └── requirements.txt      # Python dependencies
├── admin-dashboard/          # React 18 + Vite + Tailwind Admin Portal
│   ├── src/
│   │   ├── components/       # UI components & photo review modal
│   │   ├── views/            # Overview, Attendance, Locations, Users views
│   │   └── services/         # Authenticated API client & blob photo streaming
│   ├── Dockerfile            # Multi-stage Node builder + Nginx runtime
│   └── nginx.conf            # SPA routing & compression config
├── mobile-app/               # Expo SDK 51 React Native Mobile Client
│   ├── app/                  # Expo Router file-based screens
│   ├── src/                  # AuthContext, camera, GPS, and secure storage
│   ├── eas.json              # EAS Build configuration (APK & Google Play AAB)
│   └── app.json              # Expo application manifest & permissions
├── nginx/
│   └── nginx.conf            # Production reverse proxy gateway & SSL config
├── scripts/
│   ├── backup_db.sh          # Automated PostgreSQL backup script (Linux/macOS)
│   ├── backup_db.ps1         # Automated PostgreSQL backup script (Windows)
│   └── restore_db.sh         # Safe database restore script
├── docs/
│   ├── DEPLOYMENT_GUIDE.md   # Complete production VPS & Cloud deployment manual
│   ├── MANUAL_TESTING_GUIDE.md # End-to-end physical device testing guide
│   └── geoattend_postman_collection.json # Ready-to-import Postman API collection
├── docker-compose.yml        # Multi-service stack (PostgreSQL, Backend, Admin)
└── README.md
```

---

## Quick Start (Local Development)

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
# source venv/bin/activate

pip install -r requirements.txt
alembic upgrade head

# Run tests
pytest -v

# Start development server
uvicorn app.main:app --reload --port 8000
```
* Interactive Swagger API Docs: `http://localhost:8000/docs`
* Health Check: `http://localhost:8000/health`

### 2. Admin Dashboard (React + Vite)
```bash
cd admin-dashboard
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 3. Mobile App (Expo / React Native)
```bash
cd mobile-app
npm install
npx expo start
```
* Press `a` to open in Android Emulator (maps loopback to `http://10.0.2.2:8000`).
* Scan QR code with Expo Go or a custom development build on physical phones.

---

## One-Command Docker Compose Deployment

To boot the entire full-stack system locally or on a VPS:

```bash
docker compose up -d --build
```

This starts:
1. **PostgreSQL 16** containerized with automated internal health checks.
2. **FastAPI Backend** on port `8008` (auto-applies migrations upon boot).
3. **Admin Web Dashboard** on port `3001` served via Nginx.

To seed the initial superadmin account:
```bash
docker compose exec backend python scripts/create_admin.py \
  --email "admin@geoattend.com" \
  --name "Super Admin" \
  --password "AdminSecurePassword123!"
```

---

## Android Production Build (EAS Build)

Build installable APKs or Google Play Store App Bundles (.aab) with Expo Application Services:

```bash
cd mobile-app
npm install -g eas-cli
eas login

# 1. Build an installable APK for device testing:
eas build --platform android --profile preview

# 2. Build production Android App Bundle (.aab) for Google Play:
eas build --platform android --profile production
```

---

## Production Deployment & Security

For complete production server setup, AWS S3/Cloudflare R2 private bucket configuration, Let's Encrypt SSL automation, and database backup scheduling, refer to:
* **[Production Deployment & EAS Build Guide](docs/DEPLOYMENT_GUIDE.md)**
* **[Manual Testing & Hardware Verification Guide](docs/MANUAL_TESTING_GUIDE.md)**
* **[Postman API Collection](docs/geoattend_postman_collection.json)**
