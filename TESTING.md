# Testing & Verification Guide

This document maps the project report test cases (**TC1–TC17**) to automated tests and lists the manual/hardware verification steps required on physical machines.

---

## Running Automated Suites

```bash
# Backend integration & unit tests (node:test + supertest + mongodb-memory-server + socket.io-client)
cd backend
npm test

# Frontend component & hook tests (Vitest + Testing Library)
cd frontend
npm test

# Frontend lint & production build
cd frontend
npm run lint
npm run build
```

---

## Automated Test Mapping (TC1–TC17)

| Report ID | Scenario | Automated Coverage |
|---|---|---|
| **TC1** | User registration, role scoping, pending proctor approval until admin approves | `backend/tests/auth-access.test.js` ("self-registered proctor starts pending...") |
| **TC2** | Student answer-key isolation (`correctAnswer` & `assignedStudents` stripped), exam ownership isolation | `backend/tests/auth-access.test.js` ("never exposes correctAnswer...") |
| **TC3** | Exam creation & editing validation (`maxViolations` 1–10, duration 1–600, MCQ options/answers) | `backend/tests/exam-attempt-scoring.test.js` + `frontend/src/tests/createExamValidation.test.jsx` |
| **TC4** | Locking question edits once attempts exist; cascade delete on exam removal | `backend/tests/exam-attempt-scoring.test.js` |
| **TC5** | Attempt start requires live camera track before start; pre-start checks & time window enforcement | `backend/tests/exam-attempt-scoring.test.js` (window 403) + `ExamPage.jsx` live `getUserMedia` gate (manual check for hardware) |
| **TC6** | Page Visibility (`tab_switch`) detection & 10 switches logged with server timestamps | `frontend/src/tests/useProctoring.test.jsx` + `backend/tests/violation-socket-analytics.test.js` |
| **TC7** | Window focus loss (`window_blur`) while visible vs single-violation deduplication on blur+hidden | `frontend/src/tests/useProctoring.test.jsx` + `backend/tests/violation-socket-analytics.test.js` |
| **TC8** | Webcam stream loss (`webcam_lost`) on track `ended`/`mute` and polling | `frontend/src/tests/useProctoring.test.jsx` |
| **TC9** | Server atomic debounce (1500 ms) & concurrent burst protection | `backend/tests/violation-socket-analytics.test.js` ("enforces Violation Engine atomic debounce...") |
| **TC10** | Threshold warnings (`count <= T`) and auto-submit + grading + lock (`count > T`) | `backend/tests/violation-socket-analytics.test.js` (both Violation Engine & Socket.IO tests) |
| **TC11** | Post-lock refusal of answers PATCH, restart, and further violations | `backend/tests/exam-attempt-scoring.test.js` + `backend/tests/violation-socket-analytics.test.js` |
| **TC12** | Socket.IO JWT authentication, room isolation (no cross-proctor leakage), token-derived identity | `backend/tests/violation-socket-analytics.test.js` ("authenticates Socket.IO connections...") |
| **TC13** | Deterministic per-student question/option shuffling; forged `questionOrder` rejected during grading | `backend/tests/exam-attempt-scoring.test.js` ("produces distinct student question orders...") |
| **TC14** | Server-synchronized Timer (`deadlineAt` + `serverOffsetMs`), single `onExpire` call, server timeout sweeper | `frontend/src/tests/Timer.test.jsx` + `backend/tests/exam-attempt-scoring.test.js` |
| **TC15** | Weighted marks & negative marking calculation on server | `backend/tests/exam-attempt-scoring.test.js` |
| **TC16** | Analytics single MongoDB aggregation & RFC 4180 CSV export with formula-injection escaping | `backend/tests/violation-socket-analytics.test.js` ("aggregates exam analytics, escapes CSV formula injection...") |
| **TC17** | Chunked screen recordings (`ScreenRecordingChunk`), user deletion cleanup, token revocation/reset rejection | `backend/tests/violation-socket-analytics.test.js` + `backend/tests/auth-access.test.js` |

---

## Manual Verification Checklist (Physical Hardware & Browsers)

Run these checks manually on real developer/target machines before final submission:

1. **Camera Deny / Unplug Verification (TC5, TC8)**
   - Deny camera permission on `/exam/:id`: confirm **Start Exam** button stays disabled and inline permission error is shown.
   - Allow camera, click **Start Exam**, then physically unplug USB webcam (or disable camera in OS privacy settings): confirm `webcam_lost` triggers within 2 seconds and server increments violation count.
   - Submit or end exam: verify browser webcam and microphone LED/tab indicators turn off immediately.

2. **30-Minute False-Positive Soak Run**
   - Keep a student logged into a 30-minute active exam with normal typing/answering activity (without switching tabs or covering camera): verify zero false `tab_switch`, `window_blur`, or `webcam_lost` alerts and verify autosave + Timer stay synchronized across a hard browser reload.

3. **Cross-Browser & OS Matrix**
   - Verify full flow (Create Exam → Assign → Pre-start camera check → Exam → Warnings → Auto-Submit → Analytics Timeline & CSV Download) on:
     - Google Chrome (Windows & Linux)
     - Microsoft Edge (Windows)

4. **50-Client Concurrent Load Test**
   - Simulate 50 concurrent student sockets + REST autosave (`PATCH /api/attempts/:id/answers` every 10 s) + periodic `violation` events against a staging instance (`MONGO_URI` Atlas/local) to verify <200 ms p95 REST latency and no Socket.IO room cross-talk or event drops.
