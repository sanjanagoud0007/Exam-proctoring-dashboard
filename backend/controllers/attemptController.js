import Attempt from "../models/AttemptModel.js";
import ProctorLog from "../models/ProctorLogModel.js";
import Exam from "../models/ExamModel.js";
import { buildStudentExam } from "../utils/shuffleExam.js";
import { isAssignedTo } from "../utils/access.js";
import {
  DEADLINE_GRACE_MS,
  computeAttemptDeadline,
  isWithinExamWindow,
  finalizeAttemptSubmission,
} from "../services/attemptLifecycle.js";

// ================= STUDENT: START OR RESUME ATTEMPT =================

export const startAttempt = async (req, res) => {
  try {
    const { examId } = req.params;
    const exam = await Exam.findById(examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    if (!isAssignedTo(req.user, exam)) {
      return res.status(403).json({ message: "Exam not assigned to you" });
    }

    const now = new Date();
    const windowCheck = isWithinExamWindow(exam, now);
    if (!windowCheck.allowed) {
      return res.status(403).json({
        message: windowCheck.message,
        reason: windowCheck.reason,
        startTime: windowCheck.startTime,
        endTime: windowCheck.endTime,
      });
    }

    let attempt = await Attempt.findOne({
      studentId: req.user._id,
      examId: exam._id,
    });

    if (attempt) {
      if (!attempt.status || attempt.status !== "active") {
        return res.status(409).json({
          message: "Exam already submitted",
          status: attempt.status || "submitted",
          submitReason: attempt.submitReason,
          attemptId: attempt._id,
          score: attempt.score,
          maxScore: attempt.maxScore,
          violationCount: attempt.violationCount ?? 0,
        });
      }

      // Check whether active attempt has passed its server deadline
      const deadlineMs = attempt.deadlineAt
        ? new Date(attempt.deadlineAt).getTime()
        : computeAttemptDeadline(exam, attempt.startedAt || attempt.createdAt).getTime();

      if (now.getTime() > deadlineMs + DEADLINE_GRACE_MS) {
        const finalized = await finalizeAttemptSubmission({
          attempt,
          exam,
          reasonOverride: "timeout",
          studentUser: req.user,
        });
        return res.status(409).json({
          message: "Exam time has expired and your attempt was submitted",
          status: finalized.attempt?.status || "submitted",
          submitReason: finalized.attempt?.submitReason || "timeout",
          attemptId: attempt._id,
          score: finalized.attempt?.score,
          maxScore: finalized.attempt?.maxScore,
          violationCount: finalized.attempt?.violationCount ?? 0,
        });
      }

      const built = buildStudentExam(
        exam,
        req.user._id,
        attempt.questionOrder,
        attempt.optionOrders
      );

      return res.json({
        attemptId: attempt._id,
        status: attempt.status,
        resumed: true,
        serverNow: now.toISOString(),
        startedAt: attempt.startedAt,
        deadlineAt: attempt.deadlineAt,
        violationCount: attempt.violationCount ?? 0,
        maxViolations: exam.maxViolations ?? 3,
        cheatingScore: attempt.cheatingScore ?? 0,
        riskLevel: attempt.riskLevel || "Low Risk",
        answers: attempt.answers || new Array(exam.questions.length).fill(""),
        timePerQuestion: attempt.timePerQuestion || {},
        exam: built,
      });
    }

    // Create a brand new active attempt
    const built = buildStudentExam(exam, req.user._id);
    const startedAt = now;
    const deadlineAt = computeAttemptDeadline(exam, startedAt);
    const maxScore = exam.questions.reduce(
      (sum, q) => sum + (Number(q.marks) || 1),
      0
    );
    const initialAnswers = new Array(exam.questions.length).fill("");

    try {
      attempt = await Attempt.create({
        studentId: req.user._id,
        examId: exam._id,
        status: "active",
        startedAt,
        startTime: startedAt,
        deadlineAt,
        questionOrder: built.questionOrder,
        optionOrders: built.optionOrders,
        answers: initialAnswers,
        maxScore,
        violationCount: 0,
      });
    } catch (err) {
      // Handle race on duplicate start request (unique index {studentId, examId})
      if (err.code === 11000) {
        attempt = await Attempt.findOne({
          studentId: req.user._id,
          examId: exam._id,
        });
        if (!attempt || attempt.status !== "active") {
          return res.status(409).json({
            message: "Exam already submitted",
            status: attempt?.status || "submitted",
            attemptId: attempt?._id,
          });
        }
      } else {
        throw err;
      }
    }

    return res.status(201).json({
      attemptId: attempt._id,
      status: attempt.status,
      resumed: false,
      serverNow: now.toISOString(),
      startedAt: attempt.startedAt,
      deadlineAt: attempt.deadlineAt,
      violationCount: attempt.violationCount ?? 0,
      maxViolations: exam.maxViolations ?? 3,
      cheatingScore: attempt.cheatingScore ?? 0,
      riskLevel: attempt.riskLevel || "Low Risk",
      answers: attempt.answers,
      timePerQuestion: attempt.timePerQuestion || {},
      exam: built,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ================= STUDENT: SAVE ANSWERS =================

export const patchAttemptAnswers = async (req, res) => {
  try {
    const attempt = await Attempt.findById(req.params.id);
    if (!attempt) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    if (attempt.studentId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Access denied" });
    }

    if (attempt.status !== "active") {
      return res.status(409).json({
        message: "Attempt is already submitted and locked",
        status: attempt.status,
        submitReason: attempt.submitReason,
      });
    }

    const exam = await Exam.findById(attempt.examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    const now = new Date();
    const deadlineMs = attempt.deadlineAt
      ? new Date(attempt.deadlineAt).getTime()
      : Infinity;

    if (now.getTime() > deadlineMs + DEADLINE_GRACE_MS) {
      return res.status(409).json({
        message: "Attempt deadline has passed",
        status: attempt.status,
      });
    }

    const { answers, timePerQuestion } = req.body;
    if (!Array.isArray(answers) || answers.length !== exam.questions.length) {
      return res.status(400).json({
        message: `answers must be an array of length ${exam.questions.length}`,
      });
    }

    const sanitizedAnswers = answers.map((a) => (a == null ? "" : String(a)));

    const updateSet = { answers: sanitizedAnswers };
    if (timePerQuestion && typeof timePerQuestion === "object") {
      updateSet.timePerQuestion = timePerQuestion;
    }

    const updated = await Attempt.findOneAndUpdate(
      { _id: attempt._id, status: "active" },
      { $set: updateSet },
      { new: true }
    );

    if (!updated) {
      const latest = await Attempt.findById(attempt._id);
      return res.status(409).json({
        message: "Attempt is no longer active",
        status: latest?.status || "submitted",
      });
    }

    res.json({
      ok: true,
      status: updated.status,
      savedAt: now.toISOString(),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ================= STUDENT: SUBMIT ATTEMPT =================

export const submitAttempt = async (req, res) => {
  try {
    const attempt = await Attempt.findById(req.params.id);
    if (!attempt) {
      return res.status(404).json({ message: "Attempt not found" });
    }

    if (attempt.studentId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "Access denied" });
    }

    if (attempt.status !== "active") {
      return res.status(409).json({
        message: "Exam already submitted",
        status: attempt.status,
        submitReason: attempt.submitReason,
        score: attempt.score,
        maxScore: attempt.maxScore,
        violationCount: attempt.violationCount ?? 0,
        cheatingScore: attempt.cheatingScore,
        riskLevel: attempt.riskLevel,
        attempt,
      });
    }

    const exam = await Exam.findById(attempt.examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    const result = await finalizeAttemptSubmission({
      attempt,
      exam,
      answersOverride: req.body?.answers,
      reasonOverride: "manual",
      studentUser: req.user,
    });

    if (result.alreadySubmitted) {
      return res.status(409).json({
        message: "Exam already submitted",
        status: result.attempt?.status,
        submitReason: result.attempt?.submitReason,
        score: result.attempt?.score,
        maxScore: result.attempt?.maxScore,
        violationCount: result.attempt?.violationCount ?? 0,
        attempt: result.attempt,
      });
    }

    res.json({
      message: "Exam submitted successfully",
      status: result.status,
      submitReason: result.submitReason,
      score: result.score,
      maxScore: result.maxScore,
      mcqCorrect: result.mcqCorrect,
      mcqTotal: result.mcqTotal,
      cheatingScore: result.cheatingScore,
      riskLevel: result.riskLevel,
      violationCount: result.violationCount,
      attempt: result.attempt,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ================= GET STUDENT ATTEMPTS =================

export const getAttempts = async (req, res) => {
  try {
    const attempts = await Attempt.find({
      studentId: req.user._id,
    })
      .populate("examId", "title duration maxViolations questions")
      .sort({ createdAt: -1 });

    // Only expose scores once submitted/auto_submitted
    const sanitized = attempts.map((a) => {
      const obj = a.toObject();
      if (obj.status === "active") {
        obj.score = null;
      }
      if (!obj.maxScore && obj.examId?.questions?.length) {
        obj.maxScore = obj.examId.questions.reduce(
          (s, q) => s + (Number(q.marks) || 1),
          0
        );
      }
      if (obj.examId?.questions) {
        obj.examId.questionCount = obj.examId.questions.length;
        delete obj.examId.questions;
      }
      return obj;
    });

    res.json(sanitized);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ================= STAFF: ANALYTICS =================

export const getExamAnalytics = async (req, res) => {
  try {
    const { examId } = req.query;

    // Build a scope filter — proctors only see their own exams' data
    let scopedExamIds = null;
    if (req.user.role === "proctor") {
      const myExams = await Exam.find({ createdBy: req.user._id }, "_id").lean();
      scopedExamIds = myExams.map((e) => e._id);
    }

    // Build attempt filter
    let attemptFilter = {};
    if (examId) {
      // If proctor, verify they own the requested exam
      if (scopedExamIds) {
        const owned = scopedExamIds.some((id) => id.toString() === examId);
        if (!owned) {
          return res.status(403).json({ message: "Access denied" });
        }
      }
      attemptFilter = { examId };
    } else if (scopedExamIds) {
      attemptFilter = { examId: { $in: scopedExamIds } };
    }

    const logFilter = { ...attemptFilter };

    const [attempts, violationLogs] = await Promise.all([
      Attempt.find(attemptFilter)
        .populate("studentId", "name email")
        .populate("examId", "title duration questions")
        .sort({ createdAt: -1 }),
      ProctorLog.find(logFilter)
        .populate("studentId", "name email")
        .populate("examId", "title")
        .sort({ timestamp: -1 })
        .limit(200),
    ]);

    const totalAttempts = attempts.length;
    const averageScore =
      totalAttempts > 0
        ? attempts.reduce((sum, a) => sum + a.score, 0) / totalAttempts
        : 0;

    const scoresByExam = {};
    attempts.forEach((attempt) => {
      const key = attempt.examId?._id?.toString() || "unknown";
      const examMaxScore = (attempt.examId?.questions || []).reduce(
        (s, q) => s + (Number(q.marks) || 1),
        0
      );
      if (!scoresByExam[key]) {
        scoresByExam[key] = {
          examId: key,
          title: attempt.examId?.title || "Unknown exam",
          attempts: 0,
          totalScore: 0,
          maxScore: examMaxScore,
        };
      }
      scoresByExam[key].attempts += 1;
      scoresByExam[key].totalScore += attempt.score;
    });

    const examSummaries = Object.values(scoresByExam).map((row) => ({
      ...row,
      averageScore:
        row.attempts > 0
          ? Number((row.totalScore / row.attempts).toFixed(2))
          : 0,
    }));

    res.json({
      summary: {
        totalAttempts,
        averageScore: Number(averageScore.toFixed(2)),
        totalViolations: violationLogs.length,
      },
      attempts,
      violationLogs,
      examSummaries,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
