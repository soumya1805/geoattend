# GeoAttend: Physical Android Device & End-to-End Testing Guide

This guide provides step-by-step instructions for testing the **GeoAttend** mobile application on a physical Android device and verifying attendance submissions on the web admin dashboard.

---

## 1. Prerequisites & Environment Setup

### A. Network Connectivity
1. Ensure your physical Android device and your development computer are connected to the **same local Wi-Fi network**.
2. Find your computer's local IP address:
   ```powershell
   ipconfig
   # Look for IPv4 Address under your active Wi-Fi adapter (e.g. 192.168.1.50)
   ```

### B. Start Backend API
Open a terminal and start FastAPI bound to all interfaces (`0.0.0.0`):
```powershell
cd C:\Users\soumy\.gemini\antigravity\scratch\geoattend\backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
Verify accessibility from your phone's browser by navigating to `http://<YOUR_LOCAL_IP>:8000/health`. You should see `{"status":"healthy","database":"connected"}`.

### C. Start Web Admin Dashboard
Open a second terminal and start the Vite dev server:
```powershell
cd C:\Users\soumy\.gemini\antigravity\scratch\geoattend\admin-dashboard
npm run dev
```
Open `http://localhost:5173` on your computer.

### D. Start Expo Development Server
Open a third terminal and run Expo:
```powershell
cd C:\Users\soumy\.gemini\antigravity\scratch\geoattend\mobile-app
npx expo start
```
Install the **Expo Go** app from Google Play Store on your Android phone, and scan the QR code displayed in the terminal.

---

## 2. Manual Testing Scenarios on Android

### Test Case 1: First-Time Launch & Permissions Explanation
1. Launch GeoAttend in Expo Go.
2. Verify that permissions are **not** requested immediately on the welcome screen.
3. Tap **Sign In** or **Register Account**.
4. Configure Server URL in the login screen if needed (set to `http://<YOUR_LOCAL_IP>:8000`).
5. Register a new user:
   - Name: `Alex Rivera`
   - Email: `alex@example.com`
   - Password: `Password123!`
   - Agree to Privacy & Location policy checkbox.
   - Tap **Create Account**.
6. Verify successful navigation to the Home screen.

### Test Case 2: Location Permission Handling & Proximity Detection
1. On the Home tab, tap **Check My Current Location**.
2. The Android permission dialog will appear:
   - Select **While using the app**.
3. GeoAttend will obtain GPS coordinates and accuracy.
4. If you are not assigned to a site:
   - The app will display your assigned sites or indicate an assignment is required.
   - Go to the Admin Dashboard (`http://localhost:5173`) -> **Locations** tab.
   - Add a location matching your current coordinates (or set a 500m radius) and assign `Alex Rivera` to that site.
   - Tap **Refresh Location** on the phone.
5. Once inside the geofence perimeter:
   - The status banner turns **green**: *"Eligible for Attendance Check-in"*.
   - The **"Take Selfie & Check-in"** button activates.

### Test Case 3: In-App Camera & Selfie Capture
1. Tap **Take Selfie & Check-in**.
2. The Camera permission screen appears with privacy disclosures (*"GeoAttend never captures silently"*).
3. Tap **Grant Camera Permission**.
4. The camera viewfinder opens:
   - Front camera is active by default.
   - Face oval guide overlays the screen.
   - Top watermark displays verified GPS and site name.
5. Align your face and tap the shutter button.
6. The preview screen displays your captured photo with a watermark badge:
   - Tap **Retake** to confirm the shutter clears and reopens the camera.
   - Take another photo and tap **Confirm & Submit**.

### Test Case 4: Real-Time Server Verification
1. Watch the submission loader as the photo and GPS telemetry upload to `POST /checkins`.
2. The server authoritatively validates proximity and accuracy:
   - If within allowed radius ($\le 100\text{m}$ accuracy): **`VERIFIED`** screen appears with celebratory badge.
   - If poor GPS accuracy ($> 100\text{m}$): **`PENDING_REVIEW`** screen appears with explanation.
   - If outside perimeter: **`REJECTED`** screen appears.
3. Tap **View in History Tab** and verify the entry appears under Attendance History.

### Test Case 5: Duplicate Submission Prevention
1. Immediately return to the Home screen and attempt another check-in submission within 60 seconds.
2. Verify the backend returns a **429 Cooldown Notice**:
   - *"A check-in was submitted recently. Please wait at least 60 seconds between submissions."*

### Test Case 6: Supervisor Review on Admin Portal
1. Open the Admin Dashboard at `http://localhost:5173`.
2. Navigate to **Attendance Review**.
3. Locate Alex Rivera's recent submission.
4. Click **Photo**:
   - Verify the photograph decrypts and renders via the private blob stream.
   - Inspect the map link, precision accuracy, and timestamps.
   - Click **Approve (Verified)** or **Reject**.
5. Switch back to the mobile app -> **History** tab -> Pull to refresh.
6. Verify the updated status and supervisor review note update in real-time.

---

## 3. Security & Anti-Spoofing Checklist

| Security Requirement | Expected System Behavior | Verified |
|---|---|:---:|
| **No Background Tracking** | GPS is only sampled when the app is active in foreground. | [x] |
| **No Silent Photo Capture** | User must manually tap the camera shutter button. | [x] |
| **Tampered GPS Defense** | Server independently recalculates distance from raw coordinates. | [x] |
| **Private Photos** | Photo URLs require JWT Bearer authentication; 403 on IDOR. | [x] |
| **Rate Limiting** | Max 10 login attempts/min and 60s check-in cooldown. | [x] |
| **Strict File Validation** | Non-images and oversized files (>10MB) are rejected. | [x] |
