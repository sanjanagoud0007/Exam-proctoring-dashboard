# Project Report Alignment Updates (`REPORT_UPDATES.md`)

> **Note:** Do not modify the original PDF directly. Apply these updates in the source document when preparing the final report revision so the written specification matches the implemented codebase.

---

## 1. Terminology & Role Naming
- **Global terminology update**: Replace **"Teacher"** with **`proctor`** (or **Proctor** in prose) when referring to the code role (`role: "proctor"`), while keeping `student` and `admin` as documented. Self-registered proctor accounts begin with `approved: false` and require `admin` activation.

## 2. §1.4.2 Out-of-Scope List & §9.2 Future Enhancements
Update both sections to reflect features that are now **fully implemented** in the codebase rather than out-of-scope/future work:
- **Client-side AI detectors**: Face presence (`NO_FACE`), multiple faces (`MULTIPLE_FACES`), gaze/head-pose (`LOOKING_AWAY`), suspicious movement (`SUSPICIOUS_MOVEMENT`), mobile phone detection (`MOBILE_PHONE` via COCO-SSD), and virtual-camera detection (`VIRTUAL_CAMERA`) — lazy-loaded via TensorFlow.js & `@vladmandic/face-api` on the exam page.
- **Fullscreen & browser lockdown**: Automatic fullscreen enforcement (`FULLSCREEN_EXIT`), blocked copy/paste/cut (`COPY_PASTE`), right-click blocking (`RIGHT_CLICK`), and restricted shortcut keys (`KEYBOARD_SHORTCUT`).
- **Weighted violation risk scoring**: Weighted cheating score calculation (`VIOLATION_SCORES`) and risk classification (`Low Risk`, `Medium Risk`, `High Risk`) alongside the strict threshold counter (`T` in `1–10`, default `3`).
- **Deterministic question & option shuffling**: FNV-1a + Mulberry32 seeded shuffling per `(studentId, examId)` stored server-side in `Attempt.questionOrder` and `Attempt.optionOrders`.
- **Additional implemented capabilities**: Negative marking, per-exam opt-in IP/timezone VPN check, Web Audio voice activity detection (`VOICE_DETECTED`), chunked screen recording, live support chat, leaderboard, OTP password reset, PDF scorecard export, multi-language UI (`en`, `hi`, `te`), and AI MCQ generation.

## 3. Non-Functional Requirements — Privacy NFR
- **No webcam frame persistence**: Clarify that live webcam snapshots (`webcamFrame` Socket.IO event) are relayed in memory **only** to authorized exam proctors and admins, and are **never persisted** in MongoDB (`ExamSession.lastWebcamFrame` removed).
- **Opt-in third-party VPN check disclosure**: IP/timezone check (`ipapi.co`) is disabled by default (`Exam.vpnCheck: false`), configurable per exam, and explicitly disclosed on the student pre-exam verification screen.
- **Leaderboard & user deletion privacy**: Student leaderboard responses omit other students' email addresses; deleting a user cascades cleanly across `Attempt`, `ExamDraft`, `ProctorLog`, `ExamSession`, `ChatMessage`, `ScreenRecording`, and `ScreenRecordingChunk`.

## 4. Table 5.4 — MongoDB Collections
Update Table 5.4 to include all collections and key fields:
- `users`: `{ name, email, password, role ("student"|"proctor"|"admin"), approved, preferredLanguage, theme, resetPasswordToken, resetPasswordExpires }`
- `exams`: `{ title, duration, instructions, questions[{ question, type, marks, options, correctAnswer }], createdBy, assignedStudents, status, negativeMarking, negativeMarkValue, maxViolations (1..10, default 3), vpnCheck, startTime, endTime }`
- `attempts`: `{ studentId, examId, status ("active"|"submitted"|"auto_submitted"), answers, score, maxScore, violationCount, lastViolationAt, startedAt, submittedAt, deadlineAt, questionOrder, optionOrders, submitReason ("manual"|"timeout"|"auto_violation"), cheatingScore, riskLevel, timePerQuestion, durationSeconds }`
- `proctorlogs`: `{ attemptId, studentId, examId, timestamp, eventType, description, score, source ("client"|"server") }`
- `examsessions`: `{ studentId, examId, status, startedAt, endedAt, warnings, cheatingScore }` (no webcam image field)
- `screenrecordings`: `{ studentId, examId, chunkCount, mimeType, durationMs }`
- `screenrecordingchunks`: `{ recordingId, seq, data }` (one chunk per document to avoid 16 MB BSON limit)
- `chatmessages`: `{ examId, senderId, senderRole, senderName, message }`
- `otps`: `{ email, otpHash, expiresAt }`

## 5. Table 6.3 — REST Endpoints & Socket.IO Events

### REST Endpoints
- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/profile`, `PUT /api/auth/profile`, `GET /api/auth/users`, `PUT /api/auth/user/:id/approve`, `PUT /api/auth/user/:id/role`, `POST /api/auth/forgot-password`, `POST /api/auth/verify-otp`, `POST /api/auth/reset-password`
- **Exams**: `GET/POST /api/exams`, `GET/PUT/DELETE /api/exams/:id`, `GET /api/exams/student`, `POST /api/exams/assign`
- **Attempts**: `POST /api/attempts/:examId/start`, `PATCH /api/attempts/:id/answers`, `POST /api/attempts/:id/submit`, `GET /api/attempts`, `GET /api/attempts/analytics`
- **Proctoring**: `POST /api/proctor` (REST fallback wired to Violation Engine), `GET /api/proctor` (staff scoped), `GET /api/proctor/mine` (student own logs)
- **Analytics & Export**: `GET /api/analytics/exam/:examId` (single aggregation pipeline), `GET /api/analytics/exam/:examId/export.csv` (RFC 4180 + formula escaping), `GET /api/analytics/admin`
- **Recordings & Chat**: `POST /api/recordings/chunk`, `GET /api/recordings`, `GET /api/recordings/:id`, `GET/POST /api/chat/:examId`

### Socket.IO Events (Authenticated via `socket.handshake.auth.token`)
- Client → Server: `joinProctorRoom`, `joinAttemptRoom`, `joinExamChat`, `violation` (with ack callback), `webcamFrame`, `examChat`, `sessionStarted`, `sessionEnded`, `requestDashboardStats`
- Server → Client: `warning` (room `attempt:<id>`), `autoSubmit` (room `attempt:<id>`), `proctorEvent` (once to `exam:<id>:proctors` + `admins`), `webcamFrame`, `examChat`, `sessionStarted`, `sessionEnded`, `dashboardStats`

## 6. §6.7 Deployment Architecture
Update §6.7 to document the production split deployment:
- **Frontend**: Deployed on **Vercel** (`frontend/vercel.json` SPA rewrites, `VITE_API_URL`, `VITE_SOCKET_URL`).
- **Backend + Socket.IO**: Deployed on **Render** (`backend/render.yaml`, Node Web Service with `JWT_EXPIRES_IN=1d`, `DEBOUNCE_MS=1500`, `ALLOW_SEED=false`, `AUTO_APPROVE_STUDENTS=false`).
- **Database**: **MongoDB Atlas** cluster with configured Network Access and `MONGO_URI` SRV connection string.
