import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { startTestEnv, resetDb, stopTestEnv, createUserWithToken } from "./setup.js";
import Exam from "../models/ExamModel.js";
import Attempt from "../models/AttemptModel.js";
import ProctorLog from "../models/ProctorLogModel.js";
import { sweepExpiredAttempts } from "../services/attemptSweeper.js";

describe("Modules 2, 3, 5: Exam Validation, Attempt Lifecycle & Grading", () => {
  let app;

  before(async () => {
    ({ app } = await startTestEnv());
  });

  after(async () => {
    await stopTestEnv();
  });

  beforeEach(async () => {
    await resetDb();
  });

  it("validates exam creation, update, question lock after attempt, and cascade delete", async () => {
    const { user: proctor, token: pToken } = await createUserWithToken({
      name: "Proctor",
      email: "proctor@test.com",
      role: "proctor",
    });
    const { user: student } = await createUserWithToken({
      name: "Student",
      email: "stud@test.com",
      role: "student",
    });

    const baseQuestions = [
      {
        question: "Capital of France?",
        options: ["London", "Paris", "Berlin"],
        correctAnswer: "Paris",
        marks: 2,
      },
    ];

    // Out-of-range maxViolations -> 400
    const badLow = await request(app)
      .post("/api/exams")
      .set("Authorization", `Bearer ${pToken}`)
      .send({ title: "Bad", duration: 30, maxViolations: 0, questions: baseQuestions });
    assert.equal(badLow.status, 400);

    const badHigh = await request(app)
      .post("/api/exams")
      .set("Authorization", `Bearer ${pToken}`)
      .send({ title: "Bad", duration: 30, maxViolations: 11, questions: baseQuestions });
    assert.equal(badHigh.status, 400);

    // Valid exam with maxViolations = 6
    const created = await request(app)
      .post("/api/exams")
      .set("Authorization", `Bearer ${pToken}`)
      .send({
        title: "Valid Exam",
        duration: 45,
        maxViolations: 6,
        questions: baseQuestions,
      });
    assert.equal(created.status, 201);
    assert.equal(created.body.maxViolations, 6);

    const examId = created.body._id;

    // Assign & create attempt
    await Exam.updateOne({ _id: examId }, { $set: { assignedStudents: [student._id], status: "active" } });
    await Attempt.create({
      studentId: student._id,
      examId,
      status: "active",
      startedAt: new Date(),
      deadlineAt: new Date(Date.now() + 60000),
      questionOrder: [0],
      answers: [""],
    });
    await ProctorLog.create({
      studentId: student._id,
      examId,
      eventType: "tab_switch",
      description: "Test",
    });

    // Updating questions after attempt exists -> 409
    const lockRes = await request(app)
      .put(`/api/exams/${examId}`)
      .set("Authorization", `Bearer ${pToken}`)
      .send({ questions: baseQuestions });
    assert.equal(lockRes.status, 409);

    // Updating title and maxViolations still succeeds
    const updateMeta = await request(app)
      .put(`/api/exams/${examId}`)
      .set("Authorization", `Bearer ${pToken}`)
      .send({ title: "Updated Title", maxViolations: 4 });
    assert.equal(updateMeta.status, 200);
    assert.equal(updateMeta.body.title, "Updated Title");
    assert.equal(updateMeta.body.maxViolations, 4);

    // Delete cascades to attempts and logs
    const del = await request(app)
      .delete(`/api/exams/${examId}`)
      .set("Authorization", `Bearer ${pToken}`);
    assert.equal(del.status, 200);
    assert.equal(await Attempt.countDocuments({ examId }), 0);
    assert.equal(await ProctorLog.countDocuments({ examId }), 0);
  });

  it("produces distinct student question orders, resumes active attempt, ignores forged order, and enforces marks + negative marking", async () => {
    const { user: proctor } = await createUserWithToken({
      name: "Proctor",
      email: "proctor@test.com",
      role: "proctor",
    });
    const { user: s1, token: t1 } = await createUserWithToken({ name: "S1", email: "s1@test.com" });
    const { user: s2, token: t2 } = await createUserWithToken({ name: "S2", email: "s2@test.com" });
    const { user: s3, token: t3 } = await createUserWithToken({ name: "S3", email: "s3@test.com" });

    // 5 questions so probability of two matching orders is 1/120
    const questions = [1, 2, 3, 4, 5].map((n) => ({
      question: `Q${n}`,
      type: "mcq",
      options: [`${n}A`, `${n}B`, `${n}C`],
      correctAnswer: `${n}A`,
      marks: 2,
    }));

    const exam = await Exam.create({
      title: "Weighted Exam",
      duration: 30,
      maxViolations: 3,
      negativeMarking: true,
      negativeMarkValue: 0.5,
      createdBy: proctor._id,
      assignedStudents: [s1._id, s2._id, s3._id],
      status: "active",
      questions,
    });

    const start1 = await request(app)
      .post(`/api/attempts/${exam._id}/start`)
      .set("Authorization", `Bearer ${t1}`);
    const start2 = await request(app)
      .post(`/api/attempts/${exam._id}/start`)
      .set("Authorization", `Bearer ${t2}`);
    const start3 = await request(app)
      .post(`/api/attempts/${exam._id}/start`)
      .set("Authorization", `Bearer ${t3}`);

    assert.equal(start1.status, 201);
    assert.equal(start2.status, 201);
    assert.equal(start3.status, 201);

    const ord1 = JSON.stringify(start1.body.exam.questionOrder);
    const ord2 = JSON.stringify(start2.body.exam.questionOrder);
    const ord3 = JSON.stringify(start3.body.exam.questionOrder);
    assert.equal(new Set([ord1, ord2, ord3]).size >= 2, true);

    const attemptId = start1.body.attemptId;

    // Wrong array length rejected with 400
    const badPatch = await request(app)
      .patch(`/api/attempts/${attemptId}/answers`)
      .set("Authorization", `Bearer ${t1}`)
      .send({ answers: ["1A"] });
    assert.equal(badPatch.status, 400);

    // Answer Q at displayIndex 0 & 1 correctly, displayIndex 2 wrongly, 3 & 4 blank
    const dispQs = start1.body.exam.questions;
    const correctFor = (qText) => `${qText.slice(1)}A`;
    const wrongFor = (qText) => `${qText.slice(1)}B`;
    const ans = [
      correctFor(dispQs[0].question), // +2
      correctFor(dispQs[1].question), // +2
      wrongFor(dispQs[2].question),   // -0.5
      "",
      "",
    ];

    const patchOk = await request(app)
      .patch(`/api/attempts/${attemptId}/answers`)
      .set("Authorization", `Bearer ${t1}`)
      .send({ answers: ans });
    assert.equal(patchOk.status, 200);

    // Resume returns saved answers
    const resume = await request(app)
      .post(`/api/attempts/${exam._id}/start`)
      .set("Authorization", `Bearer ${t1}`);
    assert.equal(resume.status, 200);
    assert.equal(resume.body.resumed, true);
    assert.deepEqual(resume.body.answers, ans);

    // Submit with forged questionOrder in body -> server ignores client order!
    const submitRes = await request(app)
      .post(`/api/attempts/${attemptId}/submit`)
      .set("Authorization", `Bearer ${t1}`)
      .send({ answers: ans, questionOrder: [0, 0, 0, 0, 0] });
    assert.equal(submitRes.status, 200);
    assert.equal(submitRes.body.score, 3.5);
    assert.equal(submitRes.body.maxScore, 10);
    assert.equal(submitRes.body.submitReason, "manual");

    // Re-start and PATCH after submit both return 409
    const restartAfter = await request(app)
      .post(`/api/attempts/${exam._id}/start`)
      .set("Authorization", `Bearer ${t1}`);
    assert.equal(restartAfter.status, 409);

    const patchAfter = await request(app)
      .patch(`/api/attempts/${attemptId}/answers`)
      .set("Authorization", `Bearer ${t1}`)
      .send({ answers: ans });
    assert.equal(patchAfter.status, 409);

    // Leaderboard hides student emails for students
    const lbStudent = await request(app)
      .get("/api/leaderboard")
      .set("Authorization", `Bearer ${t2}`);
    assert.equal(lbStudent.status, 200);
    assert.equal(lbStudent.body[0].studentEmail, undefined);
    assert.equal(lbStudent.body[0].maxScore, 10);
  });

  it("enforces time windows, timeout submission, and server timeout sweeper", async () => {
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

    // Future exam -> 403 on start
    const futureExam = await Exam.create({
      title: "Future Exam",
      duration: 30,
      createdBy: proctor._id,
      assignedStudents: [student._id],
      status: "active",
      startTime: new Date(Date.now() + 60 * 60 * 1000),
      questions: [{ question: "Q1", options: ["A", "B"], correctAnswer: "A" }],
    });
    const futureRes = await request(app)
      .post(`/api/attempts/${futureExam._id}/start`)
      .set("Authorization", `Bearer ${sToken}`);
    assert.equal(futureRes.status, 403);

    // Active attempt expired past grace -> swept as timeout
    const openExam = await Exam.create({
      title: "Open Exam",
      duration: 10,
      createdBy: proctor._id,
      assignedStudents: [student._id],
      status: "active",
      questions: [{ question: "Q1", options: ["A", "B"], correctAnswer: "A" }],
    });

    const started = await request(app)
      .post(`/api/attempts/${openExam._id}/start`)
      .set("Authorization", `Bearer ${sToken}`);
    assert.equal(started.status, 201);

    // Force deadlineAt into the past (> 5s grace)
    await Attempt.updateOne(
      { _id: started.body.attemptId },
      { $set: { deadlineAt: new Date(Date.now() - 20000) } }
    );

    const swept = await sweepExpiredAttempts();
    assert.equal(swept, 1);

    const updated = await Attempt.findById(started.body.attemptId);
    assert.equal(updated.status, "submitted");
    assert.equal(updated.submitReason, "timeout");
  });
});
