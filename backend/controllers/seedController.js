import User from "../models/UserModel.js";
import Exam from "../models/ExamModel.js";
import Attempt from "../models/AttemptModel.js";
import ProctorLog from "../models/ProctorLogModel.js";
import ExamSession from "../models/ExamSessionModel.js";
import ExamDraft from "../models/ExamDraftModel.js";

const DEMO_PASSWORD = "Demo@123";

const sampleQuestions = (topic) => [
  {
    question: `What is a primary concept in ${topic}?`,
    type: "mcq",
    marks: 1,
    options: [
      "Core principle",
      "Unrelated term",
      "Deprecated API",
      "Random guess",
    ],
    correctAnswer: "Core principle",
  },
  {
    question: `Which statement about ${topic} is TRUE?`,
    type: "mcq",
    marks: 1,
    options: [
      "It improves maintainability",
      "It disables security",
      "It removes authentication",
      "It blocks HTTP",
    ],
    correctAnswer: "It improves maintainability",
  },
  {
    question: `Best practice when using ${topic}?`,
    type: "mcq",
    marks: 1,
    options: [
      "Follow documentation and test",
      "Skip validation",
      "Disable logging",
      "Ignore errors",
    ],
    correctAnswer: "Follow documentation and test",
  },
  {
    question: `Describe one real-world use of ${topic}.`,
    type: "descriptive",
    marks: 2,
    options: [],
    correctAnswer: "",
  },
  {
    question: `Write a short ${topic} function skeleton (pseudocode OK).`,
    type: "coding",
    marks: 2,
    options: [],
    correctAnswer: "",
  },
];

export const seedDatabase = async (req, res) => {
  if (process.env.ALLOW_SEED !== "true") {
    return res.status(403).json({
      message: "Set ALLOW_SEED=true in backend .env to enable seeding",
    });
  }

  try {
    await Promise.all([
      User.deleteMany({ email: { $regex: /@demo\.proctorai\.com$/ } }),
      Exam.deleteMany({ seeded: true }),
      Attempt.deleteMany({}),
      ProctorLog.deleteMany({}),
      ExamSession.deleteMany({}),
      ExamDraft.deleteMany({}),
    ]);

    const admin = await User.create({
      name: "Demo Admin",
      email: "admin@demo.proctorai.com",
      password: DEMO_PASSWORD,
      role: "admin",
      approved: true,
    });

    const proctor = await User.create({
      name: "Demo Proctor",
      email: "proctor@demo.proctorai.com",
      password: DEMO_PASSWORD,
      role: "proctor",
      approved: true,
    });

    const students = await User.create([
      {
        name: "Alice Student",
        email: "alice@demo.proctorai.com",
        password: DEMO_PASSWORD,
        role: "student",
        approved: true,
      },
      {
        name: "Bob Student",
        email: "bob@demo.proctorai.com",
        password: DEMO_PASSWORD,
        role: "student",
        approved: true,
      },
      {
        name: "Carol Student",
        email: "carol@demo.proctorai.com",
        password: DEMO_PASSWORD,
        role: "student",
        approved: true,
      },
    ]);

    const exam1 = await Exam.create({
      title: "JavaScript Fundamentals",
      duration: 30,
      maxViolations: 3,
      instructions:
        "Stay in fullscreen. Webcam required. Exceeding 3 violations triggers auto-submit.",
      negativeMarking: true,
      negativeMarkValue: 0.25,
      status: "active",
      seeded: true,
      createdBy: proctor._id,
      assignedStudents: students.map((s) => s._id),
      questions: sampleQuestions("JavaScript"),
    });

    const exam2 = await Exam.create({
      title: "React & Node.js Assessment",
      duration: 45,
      maxViolations: 3,
      instructions: "Answer all MCQs. Descriptive and coding are manually reviewed.",
      negativeMarking: false,
      status: "active",
      seeded: true,
      createdBy: proctor._id,
      assignedStudents: students.map((s) => s._id),
      questions: sampleQuestions("React"),
    });

    const now = Date.now();
    const [aliceAttempt, bobAttempt] = await Attempt.create([
      {
        studentId: students[0]._id, // Alice
        examId: exam1._id,
        status: "submitted",
        answers: [
          "Core principle",
          "It improves maintainability",
          "Follow documentation and test",
          "Alice answer desc",
          "Alice answer code",
        ],
        score: 3,
        maxScore: 7,
        violationCount: 1,
        cheatingScore: 15,
        riskLevel: "Low Risk",
        submitReason: "manual",
        questionOrder: [0, 1, 2, 3, 4],
        startedAt: new Date(now - 25 * 60 * 1000),
        submittedAt: new Date(now - 5 * 60 * 1000),
        endTime: new Date(now - 5 * 60 * 1000),
        durationSeconds: 1200,
      },
      {
        studentId: students[1]._id, // Bob
        examId: exam1._id,
        status: "auto_submitted",
        answers: ["Core principle", "Unrelated term", "Skip validation", "", ""],
        score: 0.5,
        maxScore: 7,
        violationCount: 4,
        cheatingScore: 75,
        riskLevel: "High Risk",
        submitReason: "auto_violation",
        questionOrder: [0, 1, 2, 3, 4],
        startedAt: new Date(now - 20 * 60 * 1000),
        submittedAt: new Date(now - 10 * 60 * 1000),
        endTime: new Date(now - 10 * 60 * 1000),
        durationSeconds: 600,
      },
      {
        studentId: students[2]._id, // Carol active on exam2
        examId: exam2._id,
        status: "active",
        answers: ["Core principle", "", "", "", ""],
        maxScore: 7,
        violationCount: 1,
        cheatingScore: 10,
        riskLevel: "Low Risk",
        questionOrder: [0, 1, 2, 3, 4],
        startedAt: new Date(now - 10 * 60 * 1000),
        deadlineAt: new Date(now + 35 * 60 * 1000),
      },
    ]);

    await ProctorLog.create([
      {
        attemptId: bobAttempt._id,
        studentId: students[1]._id,
        examId: exam1._id,
        eventType: "tab_switch",
        description: "Tab switched away from exam screen",
        score: 10,
        source: "client",
        timestamp: new Date(now - 18 * 60 * 1000),
      },
      {
        attemptId: bobAttempt._id,
        studentId: students[1]._id,
        examId: exam1._id,
        eventType: "tab_switch",
        description: "Tab switched away from exam screen",
        score: 10,
        source: "client",
        timestamp: new Date(now - 16 * 60 * 1000),
      },
      {
        attemptId: bobAttempt._id,
        studentId: students[1]._id,
        examId: exam1._id,
        eventType: "MULTIPLE_FACES",
        description: "Multiple people detected in webcam feed",
        score: 40,
        source: "client",
        timestamp: new Date(now - 14 * 60 * 1000),
      },
      {
        attemptId: bobAttempt._id,
        studentId: students[1]._id,
        examId: exam1._id,
        eventType: "LOOKING_AWAY",
        description: "Candidate looking away from screen",
        score: 15,
        source: "client",
        timestamp: new Date(now - 12 * 60 * 1000),
      },
      {
        attemptId: aliceAttempt._id,
        studentId: students[0]._id,
        examId: exam1._id,
        eventType: "LOOKING_AWAY",
        description: "Candidate looking away from screen",
        score: 15,
        source: "client",
        timestamp: new Date(now - 15 * 60 * 1000),
      },
    ]);

    await ExamSession.create({
      studentId: students[2]._id,
      examId: exam2._id,
      status: "active",
      startedAt: new Date(now - 10 * 60 * 1000),
      warnings: 1,
      cheatingScore: 10,
    });

    res.status(201).json({
      message: "Demo database seeded successfully",
      credentials: {
        password: DEMO_PASSWORD,
        admin: admin.email,
        proctor: proctor.email,
        students: students.map((s) => s.email),
      },
      counts: {
        users: 2 + students.length,
        exams: 2,
        attempts: 3,
        violations: 5,
        activeSessions: 1,
      },
      exams: [exam1, exam2],
    });
  } catch (error) {
    console.error("seedDatabase:", error);
    res.status(500).json({ message: error.message });
  }
};
