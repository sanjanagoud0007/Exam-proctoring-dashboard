import Attempt from "../models/AttemptModel.js";
import Exam from "../models/ExamModel.js";
import {
  DEADLINE_GRACE_MS,
  finalizeAttemptSubmission,
} from "./attemptLifecycle.js";

let sweeperTimer = null;

/**
 * Finds all active attempts whose server deadline + grace has passed and
 * atomically submits them with reason `"timeout"`.
 */
export async function sweepExpiredAttempts() {
  const cutoff = new Date(Date.now() - DEADLINE_GRACE_MS);
  const expiredAttempts = await Attempt.find({
    status: "active",
    deadlineAt: { $ne: null, $lt: cutoff },
  });

  if (expiredAttempts.length === 0) return 0;

  const examIds = [...new Set(expiredAttempts.map((a) => a.examId.toString()))];
  const exams = await Exam.find({ _id: { $in: examIds } });
  const examMap = new Map(exams.map((e) => [e._id.toString(), e]));

  let swept = 0;
  for (const attempt of expiredAttempts) {
    const exam = examMap.get(attempt.examId.toString());
    if (!exam) continue;
    const res = await finalizeAttemptSubmission({
      attempt,
      exam,
      reasonOverride: "timeout",
    });
    if (!res.alreadySubmitted) swept += 1;
  }

  return swept;
}

export function startAttemptSweeper(intervalMs = 30000) {
  if (sweeperTimer) return sweeperTimer;
  sweeperTimer = setInterval(() => {
    sweepExpiredAttempts().catch((err) => {
      console.warn("Attempt timeout sweep error:", err.message);
    });
  }, intervalMs);
  // Prevent sweeper timer from keeping CLI scripts or tests open if unref'd
  if (typeof sweeperTimer.unref === "function") {
    sweeperTimer.unref();
  }
  return sweeperTimer;
}

export function stopAttemptSweeper() {
  if (sweeperTimer) {
    clearInterval(sweeperTimer);
    sweeperTimer = null;
  }
}
