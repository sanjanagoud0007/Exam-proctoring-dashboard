# ProctorAI — AI-Based Exam Proctoring Dashboard

A full-stack MERN + Socket.IO platform for timed online MCQ examinations with server-authoritative proctoring, real-time monitoring, violation threshold enforcement, and analytics/CSV reporting.

---

## Architecture

- **Frontend (`frontend/`)**: React 19 + Vite 7 + Tailwind CSS 3 + React Router 7 + Axios + Recharts + `socket.io-client` + lazy-loaded TensorFlow.js / `@vladmandic/face-api` (loaded only when entering the exam room).
- **Backend (`backend/`)**: Node 22+ + Express 5 (ES Modules) + Mongoose 9 + Socket.IO 4 + JWT + bcryptjs + Nodemailer.
- **Database**: MongoDB (local `mongodb://127.0.0.1:27017/exam-proctoring` or MongoDB Atlas).

### Roles
- **`student`**: Views assigned exams, checks webcam before starting, completes timed exams, views own results and own violation logs.
- **`proctor`** (referred to as "Teacher" in the project report): Creates/edits/deletes/assigns own exams (configurable violation limit `1–10`, default `3`), approves students, monitors live exam sessions/webcam streams/chat, views candidate violation timelines, exports RFC 4180 CSV reports. Requires admin approval after self-registration.
- **`admin`**: Full platform management (approves proctors & students, assigns user roles, manages all exams, views platform analytics, optionally runs dev seeding).

---

## Local Setup

### Prerequisites
- Node.js 20+ (tested on Node 22 / 24)
- MongoDB running locally on port `27017` (or a MongoDB Atlas connection string)

### 1. Configure Environment Variables

Copy the example env files and fill in your secrets (never commit `.env` files):

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

#### Backend (`backend/.env`)
| Variable | Description | Default / Example |
|---|---|---|
| `MONGO_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/exam-proctoring` |
| `JWT_SECRET` | Strong random secret for signing JWTs | `change_me_to_a_long_random_secret` |
| `JWT_EXPIRES_IN` | JWT access token lifetime | `1d` |
| `PORT` | Express/Socket.IO port | `5000` |
| `NODE_ENV` | `development` or `production` | `development` |
| `CLIENT_ORIGIN` | Comma-separated allowed CORS origins | `http://localhost:5173` |
| `DEBOUNCE_MS` | Server violation debounce window (ms) | `1500` |
| `ALLOW_SEED` | Enables `/api/seed` in development only | `true` |
| `AUTO_APPROVE_STUDENTS` | Auto-approve newly registered students | `true` |
| `OPENAI_API_KEY` | Optional OpenAI key for AI question gen | — |
| `OPENAI_MODEL` | OpenAI model name | `gpt-4o-mini` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE` | Optional SMTP email notifications | — |

#### Frontend (`frontend/.env`)
| Variable | Description | Example |
|---|---|---|
| `VITE_API_URL` | Backend REST base URL | `http://localhost:5000/api` |
| `VITE_SOCKET_URL` | Backend Socket.IO URL | `http://localhost:5000` |

### 2. Install & Run

```bash
# Terminal 1 — Backend
cd backend
npm install
npm start       # or npm run dev

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev
```

Frontend opens at **http://localhost:5173** and backend listens on **http://localhost:5000**.

### 3. Database Migration (Upgrading Existing Attempts)

If upgrading an existing database created before Module 3 (attempt lifecycle schema update), run the idempotent migration script once:

```bash
cd backend
node scripts/migrate-attempts-status.js
```

### 4. Running Automated Tests, Lint & Build

```bash
# Backend unit + integration tests (uses mongodb-memory-server)
cd backend
npm test

# Frontend tests, ESLint, and production build
cd frontend
npm test
npm run lint
npm run build
```

---

## Deployment Guide

### 1. MongoDB Atlas Setup
1. Create a free M0 cluster in MongoDB Atlas and create a database user.
2. Under **Network Access**, allow connections from your Render service outbound IPs (or `0.0.0.0/0` if using dynamic Render IPs, protected by strong DB credentials + TLS).
3. Copy the SRV URI into `MONGO_URI`.

### 2. Backend on Render (`backend/render.yaml`)
1. Connect the repository in Render as a Web Service with **Root Directory** = `backend`.
2. Build command: `npm install` | Start command: `npm start`.
3. Set environment variables (`NODE_ENV=production`, `ALLOW_SEED=false`, `AUTO_APPROVE_STUDENTS=false`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN=1d`, `DEBOUNCE_MS=1500`, `CLIENT_ORIGIN=https://<your-vercel-domain>.vercel.app`, and optional `OPENAI_*` / `SMTP_*`).
4. Ensure WebSockets are supported (Render Web Services support Socket.IO upgrades automatically).

### 3. Frontend on Vercel
1. Import the repository in Vercel with **Root Directory** = `frontend`.
2. Framework preset: **Vite** (`npm run build`, output directory `dist`).
3. Set `VITE_API_URL=https://<your-render-service>.onrender.com/api` and `VITE_SOCKET_URL=https://<your-render-service>.onrender.com`.
4. Add `frontend/vercel.json` SPA rewrite (already present) so client routes refresh cleanly.

---

## Core API & Socket Summary

- **Auth**: `/api/auth/register`, `/api/auth/login`, `/api/auth/profile`, `/api/auth/users`, `/api/auth/user/:id/approve`, `/api/auth/user/:id/role`, `/api/auth/forgot-password`, `/api/auth/verify-otp`, `/api/auth/reset-password`
- **Exams**: `GET/POST /api/exams`, `GET/PUT/DELETE /api/exams/:id`, `GET /api/exams/student`, `POST /api/exams/assign`
- **Attempts**: `POST /api/attempts/:examId/start`, `PATCH /api/attempts/:id/answers`, `POST /api/attempts/:id/submit`, `GET /api/attempts`
- **Proctoring**: Socket events `violation` → server `warning` / `autoSubmit` / `proctorEvent`; REST fallback `POST /api/proctor`; `GET /api/proctor/mine`; `GET /api/proctor`
- **Analytics & CSV**: `GET /api/analytics/exam/:examId`, `GET /api/analytics/exam/:examId/export.csv`, `GET /api/analytics/admin`
- **Recordings & Chat**: `POST /api/recordings/chunk` (chunk-per-document storage), `GET /api/recordings`, `GET /api/recordings/:id`, `GET/POST /api/chat/:examId`
