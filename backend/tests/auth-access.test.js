import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { startTestEnv, resetDb, stopTestEnv, createUserWithToken } from "./setup.js";
import Exam from "../models/ExamModel.js";

describe("Module 1: Auth & Access Control", () => {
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

  it("self-registered proctor starts pending, cannot use app until admin approves", async () => {
    const reg = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Proctor Pending",
        email: "proctor1@test.com",
        password: "Password@123",
        role: "proctor",
      });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.approved, false);

    // Profile is allowed for pending account
    const profileRes = await request(app)
      .get("/api/auth/profile")
      .set("Authorization", `Bearer ${reg.body.token}`);
    assert.equal(profileRes.status, 200);

    // Other protected endpoints return 403 while pending
    const examsRes = await request(app)
      .get("/api/exams")
      .set("Authorization", `Bearer ${reg.body.token}`);
    assert.equal(examsRes.status, 403);
    assert.match(examsRes.body.message, /pending admin approval/i);

    // Another proctor cannot approve a proctor
    const { token: proctor2Token } = await createUserWithToken({
      name: "Proctor Two",
      email: "proctor2@test.com",
      role: "proctor",
      approved: true,
    });
    const forbiddenApprove = await request(app)
      .put(`/api/auth/user/${reg.body._id}/approve`)
      .set("Authorization", `Bearer ${proctor2Token}`);
    assert.equal(forbiddenApprove.status, 403);

    // Admin approves proctor1
    const { token: adminToken } = await createUserWithToken({
      name: "Admin",
      email: "admin@test.com",
      role: "admin",
      approved: true,
    });
    const okApprove = await request(app)
      .put(`/api/auth/user/${reg.body._id}/approve`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(okApprove.status, 200);
    assert.equal(okApprove.body.approved, true);

    const examsAfter = await request(app)
      .get("/api/exams")
      .set("Authorization", `Bearer ${reg.body.token}`);
    assert.equal(examsAfter.status, 200);
  });

  it("never exposes correctAnswer or assignedStudents to students & enforces ownership/assignment", async () => {
    const { user: proctorA, token: tokenA } = await createUserWithToken({
      name: "Proctor A",
      email: "pa@test.com",
      role: "proctor",
    });
    const { token: tokenB } = await createUserWithToken({
      name: "Proctor B",
      email: "pb@test.com",
      role: "proctor",
    });
    const { user: studentAssigned, token: s1Token } = await createUserWithToken({
      name: "Student 1",
      email: "s1@test.com",
      role: "student",
    });
    const { token: s2Token } = await createUserWithToken({
      name: "Student 2",
      email: "s2@test.com",
      role: "student",
    });

    const exam = await Exam.create({
      title: "Security Exam",
      duration: 30,
      maxViolations: 3,
      createdBy: proctorA._id,
      assignedStudents: [studentAssigned._id],
      status: "active",
      questions: [
        {
          question: "2 + 2?",
          options: ["3", "4", "5"],
          correctAnswer: "4",
        },
      ],
    });

    // Assigned student receives sanitized exam without correctAnswer or assignedStudents
    const s1Exams = await request(app)
      .get("/api/exams/student")
      .set("Authorization", `Bearer ${s1Token}`);
    assert.equal(s1Exams.status, 200);
    assert.equal(s1Exams.body.length, 1);
    assert.equal(s1Exams.body[0].questions[0].correctAnswer, undefined);
    assert.equal(s1Exams.body[0].assignedStudents, undefined);

    const s1Detail = await request(app)
      .get(`/api/exams/${exam._id}`)
      .set("Authorization", `Bearer ${s1Token}`);
    assert.equal(s1Detail.status, 200);
    assert.equal(s1Detail.body.questions[0].correctAnswer, undefined);

    // Unassigned student gets 403
    const s2Detail = await request(app)
      .get(`/api/exams/${exam._id}`)
      .set("Authorization", `Bearer ${s2Token}`);
    assert.equal(s2Detail.status, 403);

    // Proctor B sees 0 of Proctor A's exams and gets 403 on edit/delete/assign
    const pbList = await request(app)
      .get("/api/exams")
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(pbList.status, 200);
    assert.equal(pbList.body.length, 0);

    const pbEdit = await request(app)
      .put(`/api/exams/${exam._id}`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ title: "Hijacked" });
    assert.equal(pbEdit.status, 403);

    const pbDelete = await request(app)
      .delete(`/api/exams/${exam._id}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(pbDelete.status, 403);

    const pbAssign = await request(app)
      .post("/api/exams/assign")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ examId: exam._id, studentIds: [studentAssigned._id] });
    assert.equal(pbAssign.status, 403);

    // Proctor A cannot assign a proctor/admin ID as a student
    const badAssign = await request(app)
      .post("/api/exams/assign")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ examId: exam._id, studentIds: [proctorA._id] });
    assert.equal(badAssign.status, 400);
  });

  it("rejects deleted-user tokens, reset-purpose tokens, missing email on forgot-password, and production seed", async () => {
    const { user, token } = await createUserWithToken({
      name: "Temp User",
      email: "temp@test.com",
      role: "student",
    });

    await user.deleteOne();
    const deletedRes = await request(app)
      .get("/api/auth/profile")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(deletedRes.status, 401);

    const resetToken = jwt.sign(
      { id: new mongoose.Types.ObjectId().toString(), purpose: "password_reset" },
      process.env.JWT_SECRET,
      { expiresIn: "15m" }
    );
    const resetRes = await request(app)
      .get("/api/exams/student")
      .set("Authorization", `Bearer ${resetToken}`);
    assert.equal(resetRes.status, 401);

    const forgotRes = await request(app)
      .post("/api/auth/forgot-password")
      .send({});
    assert.equal(forgotRes.status, 400);

    // Production seed requires admin auth even if ALLOW_SEED=true
    const prevEnv = process.env.NODE_ENV;
    const prevAllow = process.env.ALLOW_SEED;
    process.env.NODE_ENV = "production";
    process.env.ALLOW_SEED = "true";
    try {
      const seedRes = await request(app).post("/api/seed").send({});
      assert.equal(seedRes.status, 401);
    } finally {
      process.env.NODE_ENV = prevEnv;
      process.env.ALLOW_SEED = prevAllow;
    }
  });
});
