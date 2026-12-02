import mongoose from "mongoose";
import User from "../models/UserModel.js";
import Exam from "../models/ExamModel.js";
import Attempt from "../models/AttemptModel.js";
import ProctorLog from "../models/ProctorLogModel.js";
import ExamSession from "../models/ExamSessionModel.js";
import { ownsExam } from "../utils/access.js";
import { toCsv } from "../utils/csv.js";

export const getAdminAnalytics = async (req, res) => {
  try {
    const [
      totalStudents,
      totalProctors,
      totalExams,
      totalAttempts,
      totalViolations,
      activeSessions,
      attempts,
      violationByType,
    ] = await Promise.all([
      User.countDocuments({ role: "student" }),
      User.countDocuments({ role: "proctor" }),
      Exam.countDocuments(),
      Attempt.countDocuments(),
      ProctorLog.countDocuments(),
      ExamSession.countDocuments({ status: "active" }),
      Attempt.find({ status: { $ne: "active" } })
        .populate("examId", "title questions")
        .populate("studentId", "name"),
      ProctorLog.aggregate([
        { $group: { _id: "$eventType", count: { $sum: 1 } } },
      ]),
    ]);

    const passed = attempts.filter((a) => {
      const max =
        a.maxScore ||
        (a.examId?.questions || []).reduce(
          (sum, q) => sum + (Number(q.marks) || 1),
          0
        ) ||
        1;
      return a.score >= max * 0.4;
    }).length;

    const passFailRatio = {
      pass: passed,
      fail: attempts.length - passed,
    };

    const averageScore =
      attempts.length > 0
        ? attempts.reduce((s, a) => s + a.score, 0) / attempts.length
        : 0;

    res.json({
      totalStudents,
      totalProctors,
      totalExams,
      examsConducted: totalAttempts,
      totalViolations,
      activeSessions,
      averageViolations:
        totalAttempts > 0
          ? Number((totalViolations / totalAttempts).toFixed(2))
          : 0,
      passFailRatio,
      averageScore: Number(averageScore.toFixed(2)),
      violationHeatmap: violationByType,
      recentAttempts: attempts.slice(0, 20),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Single MongoDB aggregation joining attempts -> users -> proctorlogs (sorted by timestamp)
 * with no 200-log cap.
 */
async function aggregateExamReport(exam) {
  const defaultMaxScore = (exam.questions || []).reduce(
    (sum, q) => sum + (Number(q.marks) || 1),
    0
  );

  const candidates = await Attempt.aggregate([
    { $match: { examId: exam._id } },
    {
      $lookup: {
        from: User.collection.name,
        localField: "studentId",
        foreignField: "_id",
        as: "student",
      },
    },
    { $unwind: { path: "$student", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: ProctorLog.collection.name,
        let: { attId: "$_id", studId: "$studentId", exId: "$examId" },
        pipeline: [
          {
            $match: {
              $expr: {
                $or: [
                  { $eq: ["$attemptId", "$$attId"] },
                  {
                    $and: [
                      { $eq: ["$studentId", "$$studId"] },
                      { $eq: ["$examId", "$$exId"] },
                    ],
                  },
                ],
              },
            },
          },
          { $sort: { timestamp: 1 } },
          {
            $project: {
              _id: 1,
              eventType: 1,
              description: 1,
              timestamp: 1,
              score: 1,
              source: 1,
            },
          },
        ],
        as: "violations",
      },
    },
    {
      $project: {
        attemptId: "$_id",
        studentId: "$studentId",
        name: { $ifNull: ["$student.name", "Unknown Student"] },
        email: { $ifNull: ["$student.email", ""] },
        score: { $ifNull: ["$score", 0] },
        maxScore: { $ifNull: ["$maxScore", defaultMaxScore] },
        status: { $ifNull: ["$status", "submitted"] },
        submitReason: { $ifNull: ["$submitReason", "manual"] },
        violationCount: {
          $ifNull: ["$violationCount", { $size: "$violations" }],
        },
        cheatingScore: { $ifNull: ["$cheatingScore", 0] },
        riskLevel: { $ifNull: ["$riskLevel", "Low Risk"] },
        startedAt: { $ifNull: ["$startedAt", "$startTime"] },
        submittedAt: { $ifNull: ["$submittedAt", "$endTime"] },
        violations: 1,
      },
    },
    { $sort: { score: -1, submittedAt: 1 } },
  ]);

  const submissions = candidates.length;
  const averageScore =
    submissions > 0
      ? Number(
          (
            candidates.reduce((s, c) => s + (Number(c.score) || 0), 0) /
            submissions
          ).toFixed(2)
        )
      : 0;
  const totalViolations = candidates.reduce(
    (s, c) => s + (c.violations?.length || c.violationCount || 0),
    0
  );
  const autoSubmittedCount = candidates.filter(
    (c) =>
      c.status === "auto_submitted" || c.submitReason === "auto_violation"
  ).length;

  return {
    exam: {
      _id: exam._id,
      title: exam.title,
      duration: exam.duration,
      maxViolations: exam.maxViolations ?? 3,
      maxScore: defaultMaxScore,
    },
    summary: {
      submissions,
      averageScore,
      totalViolations,
      autoSubmittedCount,
    },
    candidates,
  };
}

export const getExamAnalyticsDetail = async (req, res) => {
  try {
    const { examId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(examId)) {
      return res.status(400).json({ message: "Invalid exam ID" });
    }

    const exam = await Exam.findById(examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    if (!ownsExam(req.user, exam)) {
      return res.status(403).json({ message: "Access denied" });
    }

    const report = await aggregateExamReport(exam);
    res.json(report);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const exportExamCsv = async (req, res) => {
  try {
    const { examId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(examId)) {
      return res.status(400).json({ message: "Invalid exam ID" });
    }

    const exam = await Exam.findById(examId);
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    if (!ownsExam(req.user, exam)) {
      return res.status(403).json({ message: "Access denied" });
    }

    const { candidates } = await aggregateExamReport(exam);

    const headers = [
      "Candidate Name",
      "Candidate Email",
      "Score",
      "Max Score",
      "Status",
      "Submit Reason",
      "Violation Count",
      "Cheating Score",
      "Risk Level",
      "Started At",
      "Submitted At",
      "Violation Timeline",
    ];

    const rows = candidates.map((c) => {
      const timeline = (c.violations || [])
        .map(
          (v) =>
            `${new Date(v.timestamp).toISOString()} [${v.eventType}] ${
              v.description || ""
            }`.trim()
        )
        .join(" | ");

      return [
        c.name,
        c.email,
        c.score,
        c.maxScore,
        c.status,
        c.submitReason,
        c.violationCount,
        c.cheatingScore,
        c.riskLevel,
        c.startedAt ? new Date(c.startedAt).toISOString() : "",
        c.submittedAt ? new Date(c.submittedAt).toISOString() : "",
        timeline,
      ];
    });

    const csv = toCsv(headers, rows);
    const safeFilename = `exam-${examId}-report.csv`;

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeFilename}"`
    );
    res.status(200).send(csv);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
