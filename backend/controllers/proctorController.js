import ProctorLog from "../models/ProctorLogModel.js";
import Exam from "../models/ExamModel.js";
import User from "../models/UserModel.js";
import ExamSession from "../models/ExamSessionModel.js";
import { VIOLATION_SCORES } from "../utils/cheatingScore.js";
import { sendWarningAlertEmail } from "../services/notificationService.js";
import { ownsExam, isStudent, isAssignedTo } from "../utils/access.js";

export const createLog = async (req, res) => {
  // Only students may report violations
  if (!isStudent(req.user)) {
    return res.status(403).json({ message: "Only students may submit violation events" });
  }

  const {
    examId,
    exam,
    eventType,
    description,
    type,
    message,
  } = req.body;

  const resolvedExamId = examId || exam;
  const resolvedType = eventType || type;

  if (!resolvedExamId) {
    return res.status(400).json({ message: "examId is required" });
  }

  // Verify the exam is assigned to this student
  const examDoc = await Exam.findById(resolvedExamId);
  if (!examDoc) {
    return res.status(404).json({ message: "Exam not found" });
  }
  if (!isAssignedTo(req.user, examDoc)) {
    return res.status(403).json({ message: "Exam not assigned to you" });
  }

  const score = VIOLATION_SCORES[resolvedType] || 5;

  // Identity comes from the token; ignore any studentId from body
  const log = await ProctorLog.create({
    studentId: req.user._id,       // server-side identity
    examId: resolvedExamId,
    timestamp: new Date(),         // server-side timestamp
    eventType: resolvedType,
    description: description || message,
    score,
  });

  await ExamSession.findOneAndUpdate(
    {
      studentId: req.user._id,
      examId: resolvedExamId,
      status: "active",
    },
    { $inc: { warnings: 1, cheatingScore: score } }
  );

  try {
    const [studentDoc, examRef] = await Promise.all([
      User.findById(req.user._id),
      Exam.findById(resolvedExamId),
    ]);
    if (studentDoc && examRef) {
      sendWarningAlertEmail(studentDoc, examRef, resolvedType).catch((e) => {
        console.warn("Warning email failed", e.message);
      });
    }
  } catch (e) {
    console.warn("Warning email prep failed", e.message);
  }

  res.status(201).json(log);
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
