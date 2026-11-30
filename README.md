# ProctorAI — Exam Proctoring Dashboard

A full-stack AI exam proctoring system with real-time monitoring, violation detection, and analytics.

---

## 🚀 Quick Start (One Click)

Double-click **`START.bat`** in the project root.

> Requires: Node.js, MongoDB running locally on port 27017

---

## 🔐 Demo Credentials (after seeding)

| Role    | Email                          | Password  |
|---------|-------------------------------|-----------|
| Admin   | admin@demo.proctorai.com      | Demo@123  |
| Proctor | proctor@demo.proctorai.com    | Demo@123  |
| Student | alice@demo.proctorai.com      | Demo@123  |
| Student | bob@demo.proctorai.com        | Demo@123  |
| Student | carol@demo.proctorai.com      | Demo@123  |

---

## 📋 Manual Setup

### Prerequisites
- Node.js v18+
- MongoDB running locally (`mongodb://127.0.0.1:27017`)

### 1. Start Backend
```bash
cd backend
node server.js
```
Backend runs on **http://localhost:5000**

### 2. Start Frontend
```bash
cd frontend
npm run dev
```
Frontend runs on **http://localhost:5173**

### 3. Seed Demo Data
Open `http://localhost:5173`, login as admin, and click **"Seed demo data"** button on the admin dashboard.

Or run `SEED-FRESH.bat` after the backend is running.

---

## 🏗️ Architecture

```
frontend/          React + Vite + TailwindCSS
  src/
    pages/         Login, Dashboard, ExamPage, AdminDashboard, ProctorDashboard...
    components/    WebcamMonitor, Timer, WarningModal, Sidebar, AppLayout...
    context/       AuthContext, ThemeContext, ToastContext
    utils/         proctoring.js, faceDetection.js, browserLockdown.js...
    services/      api.js (Axios with JWT interceptors)

backend/           Node.js + Express + MongoDB
  controllers/     authController, examController, proctorController...
  models/          UserModel, ExamModel, AttemptModel, ProctorLogModel...
  routes/          authRoutes, examRoutes, proctorRoutes...
  sockets/         socket.js (Socket.IO real-time events)
  middleware/      authMiddleware, rateLimiter, errorMiddleware
```

---

## 👥 User Roles

### 🎓 Student
- View assigned exams on Dashboard
- Take exams with live proctoring
- Webcam + fullscreen required
- See results and violations

### 🔍 Proctor
- Create exams and assign to students
- Live monitor: webcam feeds, violation events
- Manage student accounts
- View recordings and analytics

### 🛡️ Admin
- Full access to all features
- User management (create, approve, ban, delete)
- Platform analytics
- Seed/reset demo data

---

## 🤖 AI Proctoring Features

| Feature | Technology |
|---------|-----------|
| Face detection | face-api.js / BlazeFace |
| No-face alert | Triggers after 2 consecutive scans |
| Multiple faces | COCO-SSD object detection |
| Phone detection | COCO-SSD |
| Looking away | Head pose estimation |
| Tab switch | `visibilitychange` event |
| Fullscreen exit | `fullscreenchange` event |
| Copy/paste block | Browser lockdown |
| Voice detection | Web Audio API |
| VPN detection | IP timezone mismatch |
| Virtual camera | Track label analysis + pixel variance |
| Screen recording | `getDisplayMedia` API |

---

## 📊 Violation Scoring

- **NO_FACE / MULTIPLE_FACES** → 10 pts
- **TAB_SWITCH** → 15 pts  
- **FULLSCREEN_EXIT** → 10 pts
- **MOBILE_PHONE** → 20 pts
- **VIRTUAL_CAMERA** → 25 pts
- **VPN_PROXY** → 20 pts
- **VOICE_DETECTED** → 5 pts

**4 violations = auto-submit** (configurable per exam)

Risk levels: `Low Risk` (0-15) → `Medium Risk` (16-40) → `High Risk` (41-75) → `Critical Risk` (76+)

---

## 🔧 Environment Variables (backend/.env)

```env
MONGO_URI=mongodb://127.0.0.1:27017/exam-proctoring
JWT_SECRET=your_super_secret_jwt_key
PORT=5000
CLIENT_ORIGIN=http://localhost:5173
NODE_ENV=development
ALLOW_SEED=true
AUTO_APPROVE_STUDENTS=true

# Optional
OPENAI_API_KEY=sk-...        # AI question generation
SMTP_HOST=smtp.gmail.com     # Email notifications
SMTP_PORT=587
SMTP_USER=your@gmail.com
SMTP_PASS=your_app_password
SMTP_FROM=your@gmail.com
```

---

## 🌐 API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Register new user |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/profile` | Get current user |
| PUT | `/api/auth/profile` | Update profile |
| POST | `/api/auth/forgot-password` | Send OTP |
| POST | `/api/auth/verify-otp` | Verify OTP |
| POST | `/api/auth/reset-password` | Reset password |
| GET | `/api/exams/student` | Student's assigned exams |
| GET | `/api/exams/:id/take` | Get exam for student |
| POST | `/api/exams/submit` | Submit exam |
| POST | `/api/exams/assign` | Assign exam to students |
| POST | `/api/exams` | Create exam |
| GET | `/api/proctor` | Get violation logs |
| POST | `/api/proctor` | Log violation |
| GET | `/api/analytics/admin` | Admin analytics |
| GET | `/api/attempts` | Student's attempts |
| GET | `/api/leaderboard` | Exam leaderboard |
| POST | `/api/seed` | Seed demo database |
| GET | `/api/health` | Health check |

---

## 💡 Submission Checklist

- ✅ Login / Register / Forgot Password
- ✅ Student Dashboard with assigned exams
- ✅ Full exam page with AI proctoring
- ✅ Webcam monitoring (face detection)
- ✅ Violation warning modals
- ✅ Auto-submit on max violations
- ✅ Admin dashboard with analytics + charts
- ✅ Proctor live monitoring (Socket.IO)
- ✅ Violations report page
- ✅ Results & leaderboard
- ✅ User management (approve/ban/delete)
- ✅ Create exam + AI question generation
- ✅ Dark mode + responsive design
- ✅ PDF scorecard download
