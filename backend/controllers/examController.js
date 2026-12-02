import Exam from "../models/ExamModel.js";
import Attempt from "../models/AttemptModel.js";
import ExamDraft from "../models/ExamDraftModel.js";
import ProctorLog from "../models/ProctorLogModel.js";
import User from "../models/UserModel.js";
import { buildStudentExam } from "../utils/shuffleExam.js";
import { finalizeAttemptSubmission } from "../services/attemptLifecycle.js";
import {
  sendExamAssignedEmail,
} from "../services/notificationService.js";
import {
  ownsExam,
  examScopeFilter,
  toStudentExam,
  isStudent,
  isAssignedTo,
} from "../utils/access.js";


// ── Shared validation helpers ─────────────────────────────────────────────────

/**
 * Validate exam fields that are common to create and update.
 * Returns an error message string, or null when valid.
 */
function validateExamFields({ title, duration, maxViolations, questions, startTime, endTime } = {}) {
  if (title !== undefined && !title.trim()) {
    return "Exam title is required";
  }

  if (duration !== undefined) {
    const d = Number(duration);
    if (!Number.isInteger(d) || d < 1 || d > 600) {
      return "Duration must be an integer between 1 and 600 minutes";
    }
  }

  if (maxViolations !== undefined) {
    const mv = Number(maxViolations);
    if (!Number.isInteger(mv) || mv < 1 || mv > 10) {
      return "Violation limit must be an integer between 1 and 10";
    }
  }

  if (startTime && endTime && new Date(endTime) <= new Date(startTime)) {
    return "End time must be after start time";
  }

  if (questions !== undefined) {
    if (!Array.isArray(questions) || questions.length === 0) {
      return "At least one question is required";
    }
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question?.trim()) return `Question ${i + 1} text is required`;
      const filled = (q.options || []).map((o) => String(o).trim()).filter(Boolean);
      if (filled.length < 2) return `Question ${i + 1} needs at least 2 non-empty options`;
      const answer = String(q.correctAnswer || "").trim();
      if (!answer) return `Question ${i + 1}: select a correct answer`;
      if (!filled.includes(answer)) return `Question ${i + 1}: correct answer must match one of the options`;
    }
  }

  return null;
}

// ================= CREATE EXAM =================

export const createExam = async (req, res) => {
  try {
    const {
      title,
      duration,
      questions,
      instructions,
      negativeMarking,
      negativeMarkValue,
      startTime,
      endTime,
      maxViolations,
      vpnCheck,
    } = req.body;

    const validationError = validateExamFields({ title, duration, maxViolations, questions, startTime, endTime });
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const exam = await Exam.create({
      title: title.trim(),
      duration: Number(duration) || 30,
      questions,
      instructions: instructions || "",
      negativeMarking: Boolean(negativeMarking),
      negativeMarkValue: Number(negativeMarkValue) || 0.25,
      maxViolations: Number(maxViolations) || 3,
      vpnCheck: Boolean(vpnCheck),
      startTime: startTime ? new Date(startTime) : undefined,
      endTime: endTime ? new Date(endTime) : undefined,
      createdBy: req.user._id,
      status: "upcoming",
    });

    res.status(201).json(exam);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


// ================= GET ALL EXAMS =================

export const getExam = async (req, res) => {
  try {
    // Students must not receive answer keys; proctors see only their own exams
    const filter = examScopeFilter(req.user);
    const exams = await Exam.find(filter)
      .populate("assignedStudents", "name email");

    // Strip answer keys and assignedStudents for students
    if (isStudent(req.user)) {
      return res.json(exams.map(toStudentExam));
    }

    // Attach attempt counts in a single aggregation (no N+1 queries)
    const examIds = exams.map((e) => e._id);
    const counts = examIds.length
      ? await Attempt.aggregate([
          { $match: { examId: { $in: examIds } } },
          { $group: { _id: "$examId", count: { $sum: 1 } } },
        ])
      : [];
    const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

    const enriched = exams.map((e) => {
      const obj = e.toObject();
      obj.attemptCount = countMap.get(e._id.toString()) || 0;
      return obj;
    });

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


// ================= GET SINGLE EXAM =================

export const getExamById = async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id)
      .populate("assignedStudents", "name email");

    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    // Students can only view exams they're assigned to
    if (isStudent(req.user)) {
      if (!isAssignedTo(req.user, exam)) {
        return res.status(403).json({ message: "Exam not assigned to you" });
      }
      return res.json(toStudentExam(exam));
    }

    // Proctors can only view exams they own
    if (!ownsExam(req.user, exam)) {
      return res.status(403).json({ message: "Access denied" });
    }

    const attemptCount = await Attempt.countDocuments({ examId: exam._id });
    const examObj = exam.toObject();
    examObj.attemptCount = attemptCount;
    examObj._attemptsExist = attemptCount > 0;

    res.json(examObj);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


// ================= SUBMIT EXAM (legacy endpoint -> delegates to attempt lifecycle) =================

export const submitExam = async (req, res) => {
  try {
    const { examId, answers, submitReason } = req.body;

    const exam = await Exam.findById(examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    if (isStudent(req.user) && !isAssignedTo(req.user, exam)) {
      return res.status(403).json({ message: "Exam not assigned to you" });
    }

    const attempt = await Attempt.findOne({
      studentId: req.user._id,
      examId,
    });

    if (!attempt) {
      return res.status(400).json({
        message: "No active attempt found. Start the exam via /api/attempts/:examId/start first.",
      });
    }

    if (attempt.status !== "active") {
      return res.status(409).json({
        message: "Exam already submitted",
        status: attempt.status,
        score: attempt.score,
        maxScore: attempt.maxScore,
        attempt,
      });
    }

    const result = await finalizeAttemptSubmission({
      attempt,
      exam,
      answersOverride: answers,
      reasonOverride: submitReason === "timeout" ? "timeout" : "manual",
      studentUser: req.user,
    });

    if (result.alreadySubmitted) {
      return res.status(409).json({
        message: "Exam already submitted",
        status: result.attempt?.status,
        score: result.attempt?.score,
        attempt: result.attempt,
      });
    }

    res.status(200).json({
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


// ================= ASSIGN EXAM =================

export const assignExamToStudents = async (req, res) => {
  try {
    const { examId, studentIds } = req.body;

    if (!examId) {
      return res.status(400).json({ message: "Exam ID is required" });
    }

    const ids = Array.isArray(studentIds)
      ? studentIds.filter(Boolean)
      : studentIds
        ? [studentIds]
        : [];

    if (ids.length === 0) {
      return res.status(400).json({ message: "Select at least one student" });
    }

    const exam = await Exam.findById(examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    // Only the exam owner (or admin) may assign
    if (!ownsExam(req.user, exam)) {
      return res.status(403).json({ message: "You do not own this exam" });
    }

    // Reject ids that are not student accounts (security: no proctors/admins in assigned list)
    const validStudents = await User.find({
      _id: { $in: ids },
      role: "student",
    }).select("_id");
    const validIds = validStudents.map((s) => s._id.toString());
    const invalidIds = ids.filter((id) => !validIds.includes(id.toString()));
    if (invalidIds.length > 0) {
      return res.status(400).json({
        message: `Some IDs are not student accounts: ${invalidIds.join(", ")}`,
      });
    }

    exam.assignedStudents = ids;
    exam.status = "active";
    await exam.save();

    const students = await User.find({ _id: { $in: ids } });
    students.forEach((student) => {
      sendExamAssignedEmail(student, exam).catch((e) => {
        console.warn("Assign email failed asynchronously:", e.message);
      });
    });

    res.json({
      message: `Exam assigned to ${ids.length} student(s)`,
      assignedCount: ids.length,
      exam,
    });

  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


// ================= GET STUDENT EXAMS =================

export const getStudentExams = async (req, res) => {
  try {
    const exams = await Exam.find({
      assignedStudents: req.user._id,
    });

    const examIds = exams.map((e) => e._id);
    const attempts = examIds.length
      ? await Attempt.find({
          studentId: req.user._id,
          examId: { $in: examIds },
        }).lean()
      : [];

    const attemptMap = new Map(
      attempts.map((a) => [a.examId.toString(), a])
    );

    // Strip answer keys and attach per-exam attempt status & score (for completed)
    const result = exams.map((exam) => {
      const safe = toStudentExam(exam);
      const attempt = attemptMap.get(exam._id.toString());
      const computedMax = (exam.questions || []).reduce(
        (s, q) => s + (Number(q.marks) || 1),
        0
      );

      const attemptStatus = attempt
        ? attempt.status || "submitted"
        : "none";

      safe.attemptStatus = attemptStatus;
      safe.attemptId = attempt?._id || null;
      safe.maxScore = attempt?.maxScore ?? computedMax;
      safe.violationCount = attempt?.violationCount ?? 0;

      if (attempt && attemptStatus !== "active") {
        safe.score = attempt.score;
        safe.submitReason = attempt.submitReason;
        safe.submittedAt = attempt.submittedAt || attempt.endTime;
      } else {
        safe.score = null;
      }

      return safe;
    });

    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


// ================= SEED EXAMS =================

export const seedExams = async (req, res) => {

  if (process.env.ALLOW_SEED !== "true") {
    return res.status(403).json({
      message: "Seeding disabled. Set ALLOW_SEED=true",
    });
  }

  try {
    const existing = await Exam.countDocuments();

    if (existing > 0) {
      return res.status(400).json({ message: "Exams already exist" });
    }

    const samples = [
      {
        title: "JavaScript Fundamentals",
        duration: 30,
        questions: [
          {
            question: "What is closure?",
            options: ["A", "B", "C"],
            correctAnswer: "A",
          },
        ],
      },
      {
        title: "Node.js Basics",
        duration: 25,
        questions: [
          {
            question: "What is npm?",
            options: ["A", "B", "C"],
            correctAnswer: "A",
          },
        ],
      },
    ];

    const created = await Exam.create(
      samples.map((exam) => ({
        ...exam,
        createdBy: req.user._id,
        seeded: true,
      }))
    );

    res.status(201).json(created);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};


// ================= REMOVE SEEDED EXAMS =================

export const removeSeededExams = async (req, res) => {

  if (process.env.ALLOW_SEED !== "true") {
    return res.status(403).json({
      message: "Seeding disabled. Set ALLOW_SEED=true",
    });
  }

  try {
    const result = await Exam.deleteMany({ seeded: true });
    res.json({ deletedCount: result.deletedCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getExamForStudent = async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    if (isStudent(req.user) && !isAssignedTo(req.user, exam)) {
      return res.status(403).json({ message: "Exam not assigned to you" });
    }

    const shuffled = buildStudentExam(exam, req.user._id);
    res.json({
      ...shuffled,
      instructions: exam.instructions,
      negativeMarking: exam.negativeMarking,
      maxViolations: exam.maxViolations,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const autosaveDraft = async (req, res) => {
  try {
    const { id } = req.params;
    const { answers, questionOrder, timePerQuestion, startedAt } =
      req.body;

    const draft = await ExamDraft.findOneAndUpdate(
      { studentId: req.user._id, examId: id },
      {
        answers,
        questionOrder,
        timePerQuestion,
        startedAt: startedAt || new Date(),
      },
      { upsert: true, new: true }
    );

    res.json(draft);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getDraft = async (req, res) => {
  try {
    const draft = await ExamDraft.findOne({
      studentId: req.user._id,
      examId: req.params.id,
    });
    res.json(draft || null);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const verifyAttendance = async (req, res) => {
  try {
    const { faceMatchScore } = req.body;
    const verified = faceMatchScore >= 0.45;
    res.json({
      verified,
      faceMatchScore,
      message: verified
        ? "Attendance verified"
        : "Face does not match profile. Try again with better lighting.",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ================= UPDATE EXAM =================
export const updateExam = async (req, res) => {
  try {
    const {
      title,
      duration,
      questions,
      instructions,
      negativeMarking,
      negativeMarkValue,
      startTime,
      endTime,
      maxViolations,
      vpnCheck,
      status,
    } = req.body;

    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    // Only exam owner (or admin) may update
    if (!ownsExam(req.user, exam)) {
      return res.status(403).json({ message: "You do not own this exam" });
    }

    // Block question edits if any attempt already exists for this exam
    if (questions !== undefined) {
      const attemptCount = await Attempt.countDocuments({ examId: exam._id });
      if (attemptCount > 0) {
        return res.status(409).json({
          message: `Cannot edit questions — ${attemptCount} attempt(s) already exist for this exam. You may still update the title, instructions, violation limit, and time window.`,
        });
      }
    }

    // Validate only the fields being updated
    const validationError = validateExamFields({
      title: title !== undefined ? title : exam.title,
      duration: duration !== undefined ? duration : exam.duration,
      maxViolations: maxViolations !== undefined ? maxViolations : exam.maxViolations,
      questions: questions !== undefined ? questions : undefined, // already blocked above if needed
      startTime: startTime !== undefined ? startTime : exam.startTime,
      endTime: endTime !== undefined ? endTime : exam.endTime,
    });
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    if (title !== undefined) exam.title = title.trim();
    if (duration !== undefined) exam.duration = Number(duration);
    if (questions !== undefined) exam.questions = questions;
    if (instructions !== undefined) exam.instructions = instructions;
    if (negativeMarking !== undefined) exam.negativeMarking = Boolean(negativeMarking);
    if (negativeMarkValue !== undefined) exam.negativeMarkValue = Number(negativeMarkValue);
    if (maxViolations !== undefined) exam.maxViolations = Number(maxViolations);
    if (vpnCheck !== undefined) exam.vpnCheck = Boolean(vpnCheck);
    if (startTime !== undefined) exam.startTime = startTime ? new Date(startTime) : undefined;
    if (endTime !== undefined) exam.endTime = endTime ? new Date(endTime) : undefined;
    if (status !== undefined) exam.status = status;

    await exam.save();
    res.json(exam);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ================= DELETE EXAM =================
export const deleteExam = async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    // Only exam owner (or admin) may delete
    if (!ownsExam(req.user, exam)) {
      return res.status(403).json({ message: "You do not own this exam" });
    }

    await exam.deleteOne();
    await Attempt.deleteMany({ examId: req.params.id });
    await ExamDraft.deleteMany({ examId: req.params.id });
    await ProctorLog.deleteMany({ examId: req.params.id });

    res.json({ message: "Exam and all associated data deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
