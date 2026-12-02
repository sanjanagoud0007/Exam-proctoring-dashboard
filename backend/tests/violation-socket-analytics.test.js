import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { io as createClient } from "socket.io-client";
import { startTestEnv, resetDb, stopTestEnv, createUserWithToken } from "./setup.js";
import Exam from "../models/ExamModel.js";
import Attempt from "../models/AttemptModel.js";
import ExamDraft from "../models/ExamDraftModel.js";
import ExamSession from "../models/ExamSessionModel.js";
import ProctorLog from "../models/ProctorLogModel.js";
import ScreenRecording from "../models/ScreenRecordingModel.js";
import ScreenRecordingChunk from "../models/ScreenRecordingChunkModel.js";
import { handleViolation } from "../services/violationEngine.js";

function connectSocket(baseUrl, token) {
  return new Promise((resolve, reject) => {
    const socket = createClient(baseUrl, {
      auth: { token },
      transports: ["websocket"],
      reconnection: false,
    });
    socket.on("connect", () => resolve(socket));
    socket.on("connect_error", (err) => reject(err));
  });
}

describe("Modules 4, 6, 7: Violation Engine, Socket Isolation, Analytics & Recordings", () => {
  let app;
  let baseUrl;

  before(async () => {
    ({ app, baseUrl } = await startTestEnv());
  });

  after(async () => {
    await stopTestEnv();
  });

  beforeEach(async () => {
    await resetDb();
  });

  it("enforces Violation Engine atomic debounce, concurrent burst protection, threshold warnings and auto-submit lock", async () => {
    const prevDebounce = process.env.DEBOUNCE_MS;
    process.env.DEBOUNCE_MS = "1500";

    const { user: proctor } = await createUserWithToken({
      name: "Proctor",
      email: "proctor@test.com",
      role: "proctor",
    });
    const { user: student, token: sToken } = await createUserWithToken({
      name: "Student",
      email: "stud@test.com",
      role: "student",
    });

    const exam = await Exam.create({
      title: "Engine Test",
      duration: 30,
      maxViolations: 3,
      createdBy: proctor._id,
      assignedStudents: [student._id],
      status: "active",
      questions: [
        { question: "Q1", options: ["A", "B"], correctAnswer: "A", marks: 5 },
      ],
    });

    const started = await request(app)
      .post(`/api/attempts/${exam._id}/start`)
      .set("Authorization", `Bearer ${sToken}`);
    const attemptId = started.body.attemptId;

    await request(app)
      .patch(`/api/attempts/${attemptId}/answers`)
      .set("Authorization", `Bearer ${sToken}`)
      .send({ answers: ["A"] });

    // Violation 1 -> warning (count = 1)
    const v1 = await handleViolation({ user: student, attemptId, type: "tab_switch" });
    assert.equal(v1.warning, true);
    assert.equal(v1.count, 1);

    // Concurrent burst inside 1.5s debounce window -> all ignored!
    const burst = await Promise.all([
      handleViolation({ user: student, attemptId, type: "window_blur" }),
      handleViolation({ user: student, attemptId, type: "tab_switch" }),
      handleViolation({ user: student, attemptId, type: "webcam_lost" }),
    ]);
    assert.equal(burst.every((r) => r.ignored && r.reason === "debounced"), true);

    // Space events beyond debounce manually via lastViolationAt
    await Attempt.updateOne({ _id: attemptId }, { $set: { lastViolationAt: new Date(Date.now() - 2000) } });
    const v2 = await handleViolation({ user: student, attemptId, type: "window_blur" });
    assert.equal(v2.warning, true);
    assert.equal(v2.count, 2);

    await Attempt.updateOne({ _id: attemptId }, { $set: { lastViolationAt: new Date(Date.now() - 2000) } });
    const v3 = await handleViolation({ user: student, attemptId, type: "webcam_lost" });
    assert.equal(v3.warning, true);
    assert.equal(v3.count, 3);

    // Violation 4 (> threshold 3) -> auto-submits, grades saved answers ("A" -> 5/5), locks attempt
    await Attempt.updateOne({ _id: attemptId }, { $set: { lastViolationAt: new Date(Date.now() - 2000) } });
    const v4 = await handleViolation({ user: student, attemptId, type: "tab_switch" });
    assert.equal(v4.autoSubmitted, true);
    assert.equal(v4.count, 4);
    assert.equal(v4.status, "auto_submitted");
    assert.equal(v4.submitReason, "auto_violation");
    assert.equal(v4.score, 5);
    assert.equal(v4.maxScore, 5);

    // Subsequent violations & answer updates are refused
    const v5 = await handleViolation({ user: student, attemptId, type: "tab_switch" });
    assert.equal(v5.ignored, true);
    assert.equal(v5.reason, "attempt_not_active");

    const patchLocked = await request(app)
      .patch(`/api/attempts/${attemptId}/answers`)
      .set("Authorization", `Bearer ${sToken}`)
      .send({ answers: ["B"] });
    assert.equal(patchLocked.status, 409);

    process.env.DEBOUNCE_MS = prevDebounce;
  });

  it("authenticates Socket.IO connections, isolates exam rooms, and delivers single proctorEvent + warning/autoSubmit", async () => {
    process.env.DEBOUNCE_MS = "10"; // Fast spacing for socket test

    // Unauthenticated & forged socket rejected
    await assert.rejects(() => connectSocket(baseUrl, undefined));
    await assert.rejects(() => connectSocket(baseUrl, "forged.jwt.token"));

    const { user: proctorA, token: paToken } = await createUserWithToken({
      name: "Proctor A",
      email: "pa@test.com",
      role: "proctor",
    });
    const { token: pbToken } = await createUserWithToken({
      name: "Proctor B",
      email: "pb@test.com",
      role: "proctor",
    });
    const { user: student, token: sToken } = await createUserWithToken({
      name: "Alice",
      email: "alice@test.com",
      role: "student",
    });

    const exam = await Exam.create({
      title: "Socket Exam",
      duration: 20,
      maxViolations: 1,
      createdBy: proctorA._id,
      assignedStudents: [student._id],
      status: "active",
      questions: [{ question: "Q1", options: ["A", "B"], correctAnswer: "A" }],
    });

    const started = await request(app)
      .post(`/api/attempts/${exam._id}/start`)
      .set("Authorization", `Bearer ${sToken}`);
    const attemptId = started.body.attemptId;

    const sSock = await connectSocket(baseUrl, sToken);
    const paSock = await connectSocket(baseUrl, paToken);
    const pbSock = await connectSocket(baseUrl, pbToken);

    paSock.emit("joinProctorRoom");
    pbSock.emit("joinProctorRoom");
    sSock.emit("joinAttemptRoom", { attemptId });

    // Give room joins a tick to settle
    await new Promise((r) => setTimeout(r, 80));

    const paEvents = [];
    const pbEvents = [];
    const warnings = [];
    const autoSubmits = [];

    paSock.on("proctorEvent", (ev) => paEvents.push(ev));
    pbSock.on("proctorEvent", (ev) => pbEvents.push(ev));
    sSock.on("warning", (w) => warnings.push(w));
    sSock.on("autoSubmit", (a) => autoSubmits.push(a));

    // Violation 1 (threshold = 1) -> warning
    const ack1 = await new Promise((resolve) =>
      sSock.emit("violation", { attemptId, type: "tab_switch", message: "Left tab" }, resolve)
    );
    assert.equal(ack1.warning, true);
    assert.equal(ack1.count, 1);

    await new Promise((r) => setTimeout(r, 50));

    // Violation 2 (> threshold 1) -> autoSubmit
    const ack2 = await new Promise((resolve) =>
      sSock.emit("violation", { attemptId, type: "window_blur", message: "Lost focus" }, resolve)
    );
    assert.equal(ack2.autoSubmitted, true);

    await new Promise((r) => setTimeout(r, 50));

    assert.equal(paEvents.length, 2); // Owner proctor got each event exactly once
    assert.equal(pbEvents.length, 0); // Other proctor got nothing
    assert.equal(warnings.length, 1);
    assert.equal(autoSubmits.length, 1);

    sSock.disconnect();
    paSock.disconnect();
    pbSock.disconnect();
    process.env.DEBOUNCE_MS = "1500";
  });

  it("aggregates exam analytics, escapes CSV formula injection, stores chunked recordings, and cleans up deleted user data", async () => {
    const { user: proctor, token: pToken } = await createUserWithToken({
      name: "Proctor",
      email: "p@test.com",
      role: "proctor",
    });
    const { token: adminToken } = await createUserWithToken({
      name: "Admin",
      email: "admin@test.com",
      role: "admin",
    });
    const { user: student, token: sToken } = await createUserWithToken({
      name: "=CMD()Evil, Student",
      email: "evil@test.com",
      role: "student",
    });

    const exam = await Exam.create({
      title: "Analytics Exam",
      duration: 30,
      maxViolations: 3,
      createdBy: proctor._id,
      assignedStudents: [student._id],
      status: "active",
      questions: [{ question: "Q1", options: ["A", "B"], correctAnswer: "A", marks: 4 }],
    });

    const started = await request(app)
      .post(`/api/attempts/${exam._id}/start`)
      .set("Authorization", `Bearer ${sToken}`);
    const attemptId = started.body.attemptId;

    await handleViolation({
      user: student,
      attemptId,
      type: "tab_switch",
      message: "+HYPERLINK(\"http://bad\")",
    });

    await request(app)
      .post(`/api/attempts/${attemptId}/submit`)
      .set("Authorization", `Bearer ${sToken}`)
      .send({ answers: ["A"] });

    // Single aggregation endpoint
    const analyticsRes = await request(app)
      .get(`/api/analytics/exam/${exam._id}`)
      .set("Authorization", `Bearer ${pToken}`);
    assert.equal(analyticsRes.status, 200);
    assert.equal(analyticsRes.body.summary.submissions, 1);
    assert.equal(analyticsRes.body.summary.averageScore, 4);
    assert.equal(analyticsRes.body.summary.totalViolations, 1);
    assert.equal(analyticsRes.body.candidates[0].violations.length, 1);

    // CSV export escapes quotes/commas and guards formula prefixes
    const csvRes = await request(app)
      .get(`/api/analytics/exam/${exam._id}/export.csv`)
      .set("Authorization", `Bearer ${pToken}`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers["content-type"], /text\/csv/);
    assert.match(csvRes.headers["content-disposition"], /attachment/);
    assert.match(csvRes.text, /"'=CMD\(\)Evil, Student"/);

    // Chunked screen recording
    const chunk0 = await request(app)
      .post("/api/recordings/chunk")
      .set("Authorization", `Bearer ${sToken}`)
      .send({ examId: exam._id, seq: 0, chunk: Buffer.from("part0").toString("base64") });
    assert.equal(chunk0.status, 200);
    assert.equal(chunk0.body.chunkCount, 1);

    const chunk1 = await request(app)
      .post("/api/recordings/chunk")
      .set("Authorization", `Bearer ${sToken}`)
      .send({ examId: exam._id, seq: 1, chunk: Buffer.from("part1").toString("base64") });
    assert.equal(chunk1.status, 200);
    assert.equal(chunk1.body.chunkCount, 2);

    assert.equal(await ScreenRecordingChunk.countDocuments({}), 2);

    const recList = await request(app)
      .get("/api/recordings")
      .set("Authorization", `Bearer ${pToken}`);
    const recDetail = await request(app)
      .get(`/api/recordings/${recList.body[0]._id}`)
      .set("Authorization", `Bearer ${pToken}`);
    assert.equal(recDetail.status, 200);
    assert.equal(recDetail.body.chunks.length, 2);

    // Create draft + session then delete user -> all associated data cleaned up
    await ExamDraft.create({ studentId: student._id, examId: exam._id, answers: ["A"] });
    await ExamSession.create({ studentId: student._id, examId: exam._id });

    const delUser = await request(app)
      .delete(`/api/users/${student._id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delUser.status, 200);

    assert.equal(await Attempt.countDocuments({ studentId: student._id }), 0);
    assert.equal(await ProctorLog.countDocuments({ studentId: student._id }), 0);
    assert.equal(await ExamDraft.countDocuments({ studentId: student._id }), 0);
    assert.equal(await ExamSession.countDocuments({ studentId: student._id }), 0);
    assert.equal(await ScreenRecording.countDocuments({ studentId: student._id }), 0);
    assert.equal(await ScreenRecordingChunk.countDocuments({}), 0);
  });

  it("supports authorized proctor interventions (warn & terminate) and runs seedDatabase cleanly", async () => {
    const { user: proctorA, token: paToken } = await createUserWithToken({
      name: "Proctor A",
      email: "pa@test.com",
      role: "proctor",
    });
    const { token: pbToken } = await createUserWithToken({
      name: "Proctor B",
      email: "pb@test.com",
      role: "proctor",
    });
    const { user: student, token: sToken } = await createUserWithToken({
      name: "Student",
      email: "stud@test.com",
      role: "student",
    });

    const exam = await Exam.create({
      title: "Intervention Exam",
      duration: 30,
      maxViolations: 3,
      createdBy: proctorA._id,
      assignedStudents: [student._id],
      status: "active",
      questions: [{ question: "Q1", options: ["A", "B"], correctAnswer: "A", marks: 5 }],
    });

    const started = await request(app)
      .post(`/api/attempts/${exam._id}/start`)
      .set("Authorization", `Bearer ${sToken}`);
    const attemptId = started.body.attemptId;

    await request(app)
      .patch(`/api/attempts/${attemptId}/answers`)
      .set("Authorization", `Bearer ${sToken}`)
      .send({ answers: ["A"] });

    // Proctor B cannot intervene on Proctor A's exam
    const forbidden = await request(app)
      .post("/api/proctor/intervene")
      .set("Authorization", `Bearer ${pbToken}`)
      .send({ attemptId, action: "warn", message: "Nope" });
    assert.equal(forbidden.status, 403);

    // Proctor A warns student -> PROCTOR_WARNING log recorded
    const warnRes = await request(app)
      .post("/api/proctor/intervene")
      .set("Authorization", `Bearer ${paToken}`)
      .send({ attemptId, action: "warn", message: "Center your webcam" });
    assert.equal(warnRes.status, 200);
    assert.equal(warnRes.body.action, "warn");

    // Proctor A terminates attempt -> auto-submitted & graded (5/5)
    const termRes = await request(app)
      .post("/api/proctor/intervene")
      .set("Authorization", `Bearer ${paToken}`)
      .send({ attemptId, action: "terminate" });
    assert.equal(termRes.status, 200);
    assert.equal(termRes.body.status, "auto_submitted");
    assert.equal(termRes.body.score, 5);

    const lockedCheck = await Attempt.findById(attemptId);
    assert.equal(lockedCheck.status, "auto_submitted");
    assert.equal(lockedCheck.submitReason, "auto_violation");

    // Seed endpoint works cleanly against the updated Attempt/ProctorLog schema
    const { token: adminToken } = await createUserWithToken({
      name: "Admin",
      email: "admin@test.com",
      role: "admin",
    });
    const prevAllow = process.env.ALLOW_SEED;
    process.env.ALLOW_SEED = "true";
    try {
      const seedRes = await request(app)
        .post("/api/seed")
        .set("Authorization", `Bearer ${adminToken}`);
      assert.equal(seedRes.status, 201);
      assert.equal(seedRes.body.counts.exams, 2);
      assert.equal(seedRes.body.counts.attempts, 3);
    } finally {
      process.env.ALLOW_SEED = prevAllow;
    }
  });
});
