import Attempt from "../models/AttemptModel.js";
import Exam from "../models/ExamModel.js";
import ExamSession from "../models/ExamSessionModel.js";
import ProctorLog from "../models/ProctorLogModel.js";
import { VIOLATION_SCORES, getRiskLevel } from "../utils/cheatingScore.js";
import { isAssignedTo } from "../utils/access.js";
import { finalizeAttemptSubmission } from "./attemptLifecycle.js";
import { sendWarningAlertEmail } from "./notificationService.js";

const REPORT_TYPES = new Map([
  ["tab_switch", "tab_switch"],
  ["window_blur", "window_blur"],
  ["webcam_lost", "webcam_lost"],
  ["webcam_off", "webcam_lost"],
]);

const UPPER_AI_TYPES = new Set([
  "NO_FACE",
  "MULTIPLE_FACES",
  "LOOKING_AWAY",
  "MOBILE_PHONE",
  "SUSPICIOUS_MOVEMENT",
  "FULLSCREEN_EXIT",
  "COPY_PASTE",
  "RIGHT_CLICK",
  "KEYBOARD_SHORTCUT",
  "VOICE_DETECTED",
  "OFFLINE",
  "VPN_PROXY",
  "VIRTUAL_CAMERA",
]);

export function normalizeViolationType(rawType) {
  if (!rawType || typeof rawType !== "string") return null;
  const trimmed = rawType.trim();
  const lower = trimmed.toLowerCase();
  if (REPORT_TYPES.has(lower)) {
    return REPORT_TYPES.get(lower);
  }
  const upper = trimmed.toUpperCase();
  if (UPPER_AI_TYPES.has(upper)) {
    return upper;
  }
  return null;
}

/**
 * Authoritative server-side Violation Engine (§5.3.2):
 *  1. Verify ownership & active status
 *  2. Atomic debounce check + violationCount increment
 *  3. Log violation with server timestamp
 *  4. Compare count against exam.maxViolations (T)
 *  5. Warn while count <= T; auto-submit, grade & lock when count > T
 */
export async function handleViolation({
  user,
  attemptId,
  examId,
  type,
  message = "",
  source = "client",
}) {
  if (!user?._id) {
    return { ignored: true, reason: "unauthorized" };
  }

  const normalizedType = normalizeViolationType(type);
  if (!normalizedType) {
    return { ignored: true, reason: "invalid_type" };
  }

  // Locate the attempt (by attemptId or fallback active attempt for examId)
  let attempt = null;
  if (attemptId) {
    attempt = await Attempt.findById(attemptId);
  } else if (examId) {
    attempt = await Attempt.findOne({
      studentId: user._id,
      examId,
    });
  }

  if (!attempt) {
    return { ignored: true, reason: "attempt_not_found" };
  }

  if (attempt.studentId.toString() !== user._id.toString()) {
    return { ignored: true, reason: "forbidden" };
  }

  if (attempt.status !== "active") {
    return {
      ignored: true,
      reason: "attempt_not_active",
      status: attempt.status,
    };
  }

  const exam = await Exam.findById(attempt.examId);
  if (!exam) {
    return { ignored: true, reason: "exam_not_found" };
  }

  if (!isAssignedTo(user, exam)) {
    return { ignored: true, reason: "not_assigned" };
  }

  const debounceMs = Number(process.env.DEBOUNCE_MS) || 1500;
  const now = new Date();
  const debounceCutoff = new Date(now.getTime() - debounceMs);
  const eventScore = VIOLATION_SCORES[normalizedType] || 5;

  // Atomic check-and-increment: prevents double-counting concurrent events
  const updated = await Attempt.findOneAndUpdate(
    {
      _id: attempt._id,
      status: "active",
      $or: [
        { lastViolationAt: null },
        { lastViolationAt: { $exists: false } },
        { lastViolationAt: { $lte: debounceCutoff } },
      ],
    },
    {
      $inc: { violationCount: 1, cheatingScore: eventScore },
      $set: { lastViolationAt: now },
    },
    { new: true }
  );

  if (!updated) {
    // Distinguish locked vs debounced
    const latest = await Attempt.findById(attempt._id).select("status");
    if (!latest || latest.status !== "active") {
      return {
        ignored: true,
        reason: "attempt_not_active",
        status: latest?.status,
      };
    }
    return { ignored: true, reason: "debounced" };
  }

  const riskLevel = getRiskLevel(updated.cheatingScore);
  if (updated.riskLevel !== riskLevel) {
    await Attempt.updateOne({ _id: updated._id }, { $set: { riskLevel } });
    updated.riskLevel = riskLevel;
  }

  const log = await ProctorLog.create({
    attemptId: updated._id,
    studentId: user._id,
    examId: exam._id,
    timestamp: now,
    eventType: normalizedType,
    description: message || `Violation: ${normalizedType}`,
    score: eventScore,
    source: source === "server" ? "server" : "client",
  });

  await ExamSession.findOneAndUpdate(
    {
      studentId: user._id,
      examId: exam._id,
      status: "active",
    },
    {
      $inc: { warnings: 1, cheatingScore: eventScore },
    }
  );

  sendWarningAlertEmail(user, exam, normalizedType).catch((e) => {
    console.warn("Warning email failed:", e.message);
  });

  const threshold = Number(exam.maxViolations) || 3;
  const count = updated.violationCount;

  if (count > threshold) {
    const finalized = await finalizeAttemptSubmission({
      attempt: updated,
      exam,
      reasonOverride: "auto_violation",
      statusOverride: "auto_submitted",
      studentUser: user,
    });

    return {
      autoSubmitted: true,
      warning: false,
      count,
      threshold,
      type: normalizedType,
      message: log.description,
      attemptId: updated._id.toString(),
      examId: exam._id.toString(),
      timestamp: now,
      eventScore,
      cheatingScore: finalized.cheatingScore ?? updated.cheatingScore,
      riskLevel: finalized.riskLevel ?? riskLevel,
      score: finalized.score,
      maxScore: finalized.maxScore,
      status: "auto_submitted",
      submitReason: "auto_violation",
      log,
    };
  }

  return {
    warning: true,
    autoSubmitted: false,
    count,
    threshold,
    type: normalizedType,
    message: log.description,
    attemptId: updated._id.toString(),
    examId: exam._id.toString(),
    timestamp: now,
    eventScore,
    cheatingScore: updated.cheatingScore,
    riskLevel,
    log,
  };
}
