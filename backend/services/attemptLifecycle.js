import Attempt from "../models/AttemptModel.js";
import Exam from "../models/ExamModel.js";
import ExamDraft from "../models/ExamDraftModel.js";
import ExamSession from "../models/ExamSessionModel.js";
import ProctorLog from "../models/ProctorLogModel.js";
import User from "../models/UserModel.js";
import { calculateExamScore } from "../utils/scoreExam.js";
import { calculateCheatingScore } from "../utils/cheatingScore.js";
import { sendResultPublishedEmail } from "./notificationService.js";

export const DEADLINE_GRACE_MS = 5000;

export const computeAttemptDeadline = (exam, startedAt) => {
  const startMs = new Date(startedAt).getTime();
  const durationDeadlineMs = startMs + Number(exam.duration || 30) * 60 * 1000;
  if (exam.endTime) {
    const endMs = new Date(exam.endTime).getTime();
    return new Date(Math.min(durationDeadlineMs, endMs));
  }
  return new Date(durationDeadlineMs);
};

export const isWithinExamWindow = (exam, now = new Date()) => {
  const nowMs = now.getTime();
  if (exam.status === "completed") {
    return { allowed: false, reason: "closed", message: "Exam is closed" };
  }
  if (exam.startTime && nowMs < new Date(exam.startTime).getTime()) {
    return {
      allowed: false,
      reason: "not_started",
      message: "Exam has not opened yet",
      startTime: exam.startTime,
    };
  }
  if (exam.endTime && nowMs > new Date(exam.endTime).getTime()) {
    return {
      allowed: false,
      reason: "closed",
      message: "Exam window has closed",
      endTime: exam.endTime,
    };
  }
  return { allowed: true };
};

/**
 * Atomically submit/lock an active attempt on the server.
 * Grades using the server-stored `questionOrder` only.
 */
export const finalizeAttemptSubmission = async ({
  attempt,
  exam,
  answersOverride = null,
  reasonOverride = null,
  statusOverride = null,
  studentUser = null,
}) => {
  if (!attempt || attempt.status !== "active") {
    return {
      alreadySubmitted: true,
      attempt,
    };
  }

  const now = new Date();
  const deadlineMs = attempt.deadlineAt
    ? new Date(attempt.deadlineAt).getTime()
    : Infinity;
  const pastDeadline = now.getTime() > deadlineMs + DEADLINE_GRACE_MS;

  let finalStatus = "submitted";
  let finalReason = "manual";

  if (
    statusOverride === "auto_submitted" ||
    reasonOverride === "auto_violation"
  ) {
    finalStatus = "auto_submitted";
    finalReason = "auto_violation";
  } else if (pastDeadline || reasonOverride === "timeout") {
    finalStatus = "submitted";
    finalReason = "timeout";
  } else if (reasonOverride === "manual") {
    finalStatus = "submitted";
    finalReason = "manual";
  }

  const questionCount = exam.questions?.length || 0;
  const baseAnswers =
    Array.isArray(answersOverride) && answersOverride.length === questionCount
      ? answersOverride.map((a) => (a == null ? "" : String(a)))
      : Array.isArray(attempt.answers) && attempt.answers.length === questionCount
        ? attempt.answers
        : new Array(questionCount).fill("");

  const { score, maxScore, mcqCorrect, mcqTotal } = calculateExamScore(
    exam,
    baseAnswers,
    attempt.questionOrder
  );

  const logs = await ProctorLog.find({
    $or: [
      { attemptId: attempt._id },
      { studentId: attempt.studentId, examId: exam._id },
    ],
  })
    .select("eventType")
    .lean();

  const { cheatingScore, riskLevel } = calculateCheatingScore(
    logs.map((l) => l.eventType)
  );

  const startedAtMs = new Date(
    attempt.startedAt || attempt.startTime || attempt.createdAt || now
  ).getTime();
  const durationSeconds = Math.max(0, Math.floor((now.getTime() - startedAtMs) / 1000));

  const updated = await Attempt.findOneAndUpdate(
    { _id: attempt._id, status: "active" },
    {
      $set: {
        answers: baseAnswers,
        score,
        maxScore,
        cheatingScore,
        riskLevel,
        status: finalStatus,
        submitReason: finalReason,
        submittedAt: now,
        endTime: now,
        durationSeconds,
      },
    },
    { new: true }
  );

  if (!updated) {
    const current = await Attempt.findById(attempt._id);
    return {
      alreadySubmitted: true,
      attempt: current,
    };
  }

  await Promise.all([
    ExamDraft.deleteOne({
      studentId: attempt.studentId,
      examId: exam._id,
    }),
    ExamSession.updateMany(
      { studentId: attempt.studentId, examId: exam._id, status: "active" },
      { $set: { status: "completed", endedAt: now } }
    ),
  ]);

  const recipient = studentUser || (await User.findById(attempt.studentId).lean());
  if (recipient?.email) {
    sendResultPublishedEmail(recipient, exam, updated).catch((e) => {
      console.warn("Result email failed asynchronously:", e.message);
    });
  }

  return {
    alreadySubmitted: false,
    attempt: updated,
    status: finalStatus,
    submitReason: finalReason,
    score,
    maxScore,
    mcqCorrect,
    mcqTotal,
    cheatingScore,
    riskLevel,
    violationCount: updated.violationCount,
  };
};
