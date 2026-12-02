import Attempt from "../models/AttemptModel.js";
import Exam from "../models/ExamModel.js";
import { isStudent, isProctor, ownsExam } from "../utils/access.js";

export const getLeaderboard = async (req, res) => {
  try {
    const { examId } = req.query;
    const filter = { status: { $ne: "active" } };

    if (isProctor(req.user)) {
      const myExams = await Exam.find({ createdBy: req.user._id }, "_id").lean();
      const myExamIds = myExams.map((e) => e._id);
      if (examId) {
        const target = await Exam.findById(examId);
        if (!target || !ownsExam(req.user, target)) {
          return res.status(403).json({ message: "Access denied" });
        }
        filter.examId = examId;
      } else {
        filter.examId = { $in: myExamIds };
      }
    } else if (examId) {
      filter.examId = examId;
    }

    const attempts = await Attempt.find(filter)
      .populate("studentId", "name email")
      .populate("examId", "title duration questions")
      .sort({ score: -1, durationSeconds: 1, createdAt: 1 })
      .limit(50);

    const hideEmails = isStudent(req.user);

    const ranked = attempts.map((a, index) => {
      const sumMarks = (a.examId?.questions || []).reduce(
        (sum, q) => sum + (Number(q.marks) || 1),
        0
      );
      const row = {
        rank: index + 1,
        studentName: a.studentId?.name || "Student",
        examTitle: a.examId?.title,
        score: a.score,
        maxScore: a.maxScore || sumMarks || 0,
        durationSeconds: a.durationSeconds,
        riskLevel: a.riskLevel,
        cheatingScore: a.cheatingScore,
        completedAt: a.submittedAt || a.endTime || a.createdAt,
      };
      if (!hideEmails) {
        row.studentEmail = a.studentId?.email;
      }
      return row;
    });

    res.json(ranked);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
