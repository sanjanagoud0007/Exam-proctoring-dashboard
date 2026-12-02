import ProctorLog from "../models/ProctorLogModel.js";
import Exam from "../models/ExamModel.js";
import Attempt from "../models/AttemptModel.js";
import ExamSession from "../models/ExamSessionModel.js";
import User from "../models/UserModel.js";
import { isStudent, ownsExam } from "../utils/access.js";
import { handleViolation } from "../services/violationEngine.js";
import { finalizeAttemptSubmission } from "../services/attemptLifecycle.js";
import { getRiskLevel, VIOLATION_SCORES } from "../utils/cheatingScore.js";
import { getIO } from "../sockets/socket.js";

export const createLog = async (req, res) => {
  if (!isStudent(req.user)) {
    return res.status(403).json({
      message: "Only students may submit violation events",
    });
  }

  const {
    attemptId,
    examId,
    exam,
    eventType,
    type,
    description,
    message,
  } = req.body;

  const resolvedExamId = examId || exam;
  const resolvedType = eventType || type;

  if (!attemptId && !resolvedExamId) {
    return res.status(400).json({ message: "attemptId or examId is required" });
  }
  if (!resolvedType) {
    return res.status(400).json({ message: "eventType or type is required" });
  }

  const result = await handleViolation({
    user: req.user,
    attemptId,
    examId: resolvedExamId,
    type: resolvedType,
    message: description || message,
    source: "client",
  });

  if (result.ignored) {
    if (result.reason === "not_assigned" || result.reason === "forbidden") {
      return res.status(403).json({ message: "Access denied" });
    }
    if (result.reason === "exam_not_found" || result.reason === "attempt_not_found") {
      return res.status(404).json({ message: "Attempt or exam not found" });
    }
    if (result.reason === "invalid_type") {
      return res.status(400).json({ message: "Invalid violation event type" });
    }
    if (result.reason === "attempt_not_active") {
      return res.status(409).json({
        ignored: true,
        reason: result.reason,
        status: result.status,
      });
    }
    return res.status(200).json({
      ignored: true,
      reason: result.reason,
    });
  }

  // Relay to sockets when triggered via REST fallback
  const io = getIO();
  if (io) {
    const proctorPayload = {
      type: result.type,
      message: result.message,
      studentId: req.user._id,
      studentName: req.user.name,
      examId: result.examId,
      attemptId: result.attemptId,
      count: result.count,
      threshold: result.threshold,
      autoSubmitted: result.autoSubmitted,
      score: result.eventScore,
      cheatingScore: result.cheatingScore,
      riskLevel: result.riskLevel,
      timestamp: result.timestamp.getTime(),
      serverTime: result.timestamp.toISOString(),
    };

    io.to(`exam:${result.examId}:proctors`)
      .to("admins")
      .emit("proctorEvent", proctorPayload);

    if (result.autoSubmitted) {
      io.to(`attempt:${result.attemptId}`).emit("autoSubmit", {
        attemptId: result.attemptId,
        examId: result.examId,
        count: result.count,
        threshold: result.threshold,
        status: "auto_submitted",
        submitReason: "auto_violation",
        score: result.score,
        maxScore: result.maxScore,
        message: "Your exam was submitted automatically after exceeding the violation limit.",
      });
      io.to(`exam:${result.examId}:proctors`)
        .to("admins")
        .emit("sessionEnded", {
          studentId: req.user._id,
          studentName: req.user.name,
          examId: result.examId,
          reason: "auto_violation",
        });
    } else {
      io.to(`attempt:${result.attemptId}`).emit("warning", {
        attemptId: result.attemptId,
        examId: result.examId,
        type: result.type,
        count: result.count,
        threshold: result.threshold,
        message: result.message,
        cheatingScore: result.cheatingScore,
        riskLevel: result.riskLevel,
      });
    }
  }

  res.status(201).json(result);
};

export const getLogs = async (req, res) => {
  try {
    // Admin: all logs; proctor: only logs for exams they own
    let filter = {};

    if (req.user.role === "proctor") {
      const myExams = await Exam.find({ createdBy: req.user._id }, "_id").lean();
      const myExamIds = myExams.map((e) => e._id);
      filter = { examId: { $in: myExamIds } };
    }

    const logs = await ProctorLog.find(filter)
      .populate("studentId", "name email")
      .populate("examId", "title")
      .sort({ timestamp: -1 });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getMyLogs = async (req, res) => {
  try {
    const logs = await ProctorLog.find({ studentId: req.user._id })
      .populate("examId", "title")
      .sort({ timestamp: -1 });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Staff intervention on an active student attempt:
 *  - action: "warn" -> sends live proctor notice + records server log
 *  - action: "terminate" -> logs PROCTOR_TERMINATED + auto-submits & locks attempt
 */
export const interveneCandidate = async (req, res) => {
  try {
    const { attemptId, studentId, examId, action, message } = req.body;

    if (!["warn", "terminate"].includes(action)) {
      return res.status(400).json({ message: "Action must be 'warn' or 'terminate'" });
    }

    let attempt = null;
    if (attemptId) {
      attempt = await Attempt.findById(attemptId);
    } else if (studentId && examId) {
      attempt = await Attempt.findOne({ studentId, examId });
    } else {
      return res.status(400).json({ message: "attemptId or (studentId and examId) required" });
    }

    if (!attempt) {
      return res.status(404).json({ message: "Active attempt not found" });
    }

    const exam = await Exam.findById(attempt.examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }
    if (!ownsExam(req.user, exam)) {
      return res.status(403).json({ message: "You do not own this exam" });
    }

    if (attempt.status !== "active") {
      return res.status(409).json({
        message: "Attempt is already submitted",
        status: attempt.status,
      });
    }

    const now = new Date();
    const eventType = action === "terminate" ? "PROCTOR_TERMINATED" : "PROCTOR_WARNING";
    const eventScore = VIOLATION_SCORES[eventType] || 15;
    const note =
      message?.trim() ||
      (action === "terminate"
        ? `Exam terminated by proctor (${req.user.name})`
        : `Proctor notice (${req.user.name}): Please follow exam guidelines.`);

    const studentDoc = await User.findById(attempt.studentId).select("name email");

    const updatedAttempt = await Attempt.findByIdAndUpdate(
      attempt._id,
      {
        $inc: { cheatingScore: eventScore },
        $set: { riskLevel: getRiskLevel((attempt.cheatingScore || 0) + eventScore) },
      },
      { new: true }
    );

    await ProctorLog.create({
      attemptId: attempt._id,
      studentId: attempt.studentId,
      examId: exam._id,
      timestamp: now,
      eventType,
      description: note,
      score: eventScore,
      source: "server",
    });

    await ExamSession.findOneAndUpdate(
      { studentId: attempt.studentId, examId: exam._id, status: "active" },
      { $inc: { warnings: 1, cheatingScore: eventScore } }
    );

    const io = getIO();

    if (action === "terminate") {
      const finalized = await finalizeAttemptSubmission({
        attempt: updatedAttempt,
        exam,
        reasonOverride: "auto_violation",
        statusOverride: "auto_submitted",
      });

      if (io) {
        io.to(`attempt:${attempt._id}`).emit("autoSubmit", {
          attemptId: attempt._id.toString(),
          examId: exam._id.toString(),
          count: updatedAttempt.violationCount ?? 0,
          threshold: exam.maxViolations ?? 3,
          status: "auto_submitted",
          submitReason: "auto_violation",
          score: finalized.score,
          maxScore: finalized.maxScore,
          message: note,
        });
        io.to(`exam:${exam._id}:proctors`)
          .to("admins")
          .emit("proctorEvent", {
            type: eventType,
            message: note,
            studentId: attempt.studentId,
            studentName: studentDoc?.name || "Student",
            examId: exam._id.toString(),
            attemptId: attempt._id.toString(),
            autoSubmitted: true,
            timestamp: now.getTime(),
          });
        io.to(`exam:${exam._id}:proctors`)
          .to("admins")
          .emit("sessionEnded", {
            studentId: attempt.studentId,
            studentName: studentDoc?.name || "Student",
            examId: exam._id.toString(),
            reason: "proctor_terminated",
          });
      }

      return res.json({
        ok: true,
        action: "terminate",
        status: finalized.status,
        score: finalized.score,
        maxScore: finalized.maxScore,
        message: note,
      });
    }

    if (io) {
      io.to(`attempt:${attempt._id}`).emit("proctorNotice", {
        attemptId: attempt._id.toString(),
        examId: exam._id.toString(),
        message: note,
        proctorName: req.user.name,
        cheatingScore: updatedAttempt.cheatingScore,
        riskLevel: updatedAttempt.riskLevel,
      });
      io.to(`exam:${exam._id}:proctors`)
        .to("admins")
        .emit("proctorEvent", {
          type: eventType,
          message: note,
          studentId: attempt.studentId,
          studentName: studentDoc?.name || "Student",
          examId: exam._id.toString(),
          attemptId: attempt._id.toString(),
          timestamp: now.getTime(),
        });
    }

    res.json({
      ok: true,
      action: "warn",
      message: note,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
