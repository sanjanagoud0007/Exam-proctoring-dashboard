import { Server } from "socket.io";
import Attempt from "../models/AttemptModel.js";
import ExamSession from "../models/ExamSessionModel.js";
import Exam from "../models/ExamModel.js";
import { authenticateToken } from "../middleware/authMiddleware.js";
import { isAssignedTo, ownsExam } from "../utils/access.js";
import { handleViolation } from "../services/violationEngine.js";

let ioInstance = null;

export const getIO = () => ioInstance;

export const initSocket = (server) => {
  const allowedOrigins = (
    process.env.CLIENT_ORIGIN ||
    "http://localhost:5173,https://exam-proctoring-dashboard.vercel.app"
  )
    .split(",")
    .map((o) => o.trim());

  const io = new Server(server, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      methods: ["GET", "POST"],
      credentials: true,
    },
  });

  ioInstance = io;

  // ── Socket.IO auth middleware ───────────────────────────────────────────────
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error("Authentication required"));
    }
    try {
      const user = await authenticateToken(token);
      if (!user) {
        return next(new Error("User not found"));
      }
      if (user.role !== "admin" && user.approved !== true) {
        return next(new Error("Account pending admin approval"));
      }
      socket.data.user = user;
      return next();
    } catch (err) {
      return next(new Error(err.message || "Authentication failed"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.data.user;
    console.log(`Socket connected: ${socket.id} [${user.role}] ${user.email}`);

    // ── Join rooms appropriate to the user's role ────────────────────────────
    socket.on("joinProctorRoom", async () => {
      if (user.role === "admin") {
        socket.join("admins");
        socket.join("staff");
      } else if (user.role === "proctor") {
        socket.join("staff");
        try {
          const myExams = await Exam.find({ createdBy: user._id }, "_id").lean();
          for (const exam of myExams) {
            socket.join(`exam:${exam._id}:proctors`);
          }
        } catch (e) {
          console.warn("joinProctorRoom exam lookup failed:", e.message);
        }
      }
    });

    socket.on("joinAttemptRoom", async ({ attemptId }) => {
      if (user.role !== "student" || !attemptId) return;
      try {
        const attempt = await Attempt.findById(attemptId).select("studentId");
        if (attempt && attempt.studentId.toString() === user._id.toString()) {
          socket.join(`attempt:${attempt._id}`);
        }
      } catch (e) {
        console.warn("joinAttemptRoom error:", e.message);
      }
    });

    socket.on("joinExamChat", async ({ examId }) => {
      if (!examId) return;
      try {
        const exam = await Exam.findById(examId);
        if (!exam) return;

        if (ownsExam(user, exam) || isAssignedTo(user, exam)) {
          socket.join(`exam-chat-${examId}`);
        }
      } catch (e) {
        console.warn("joinExamChat error:", e.message);
      }
    });

    // ── Authoritative Violation Engine channel ───────────────────────────────
    socket.on("violation", async (data = {}, ack) => {
      if (user.role !== "student") {
        if (typeof ack === "function") ack({ ignored: true, reason: "forbidden" });
        return;
      }

      const { attemptId, examId, type, message } = data;
      try {
        if (attemptId) {
          const attemptCheck = await Attempt.findById(attemptId).select("studentId");
          if (
            attemptCheck &&
            attemptCheck.studentId.toString() === user._id.toString()
          ) {
            socket.join(`attempt:${attemptCheck._id}`);
          }
        }

        const result = await handleViolation({
          user,
          attemptId,
          examId,
          type,
          message,
          source: "client",
        });

        if (result.ignored) {
          if (typeof ack === "function") ack(result);
          return;
        }

        // Ensure socket is in attempt room for warning / autoSubmit delivery
        socket.join(`attempt:${result.attemptId}`);

        const proctorPayload = {
          type: result.type,
          message: result.message,
          studentId: user._id,
          studentName: user.name,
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

        // Emit ONCE to exam staff + admins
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
            message:
              "Your exam was submitted automatically after exceeding the violation limit.",
          });

          io.to(`exam:${result.examId}:proctors`)
            .to("admins")
            .emit("sessionEnded", {
              studentId: user._id,
              studentName: user.name,
              examId: result.examId,
              reason: "auto_violation",
              timestamp: Date.now(),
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

        if (typeof ack === "function") {
          ack({
            ok: true,
            warning: result.warning,
            autoSubmitted: result.autoSubmitted,
            count: result.count,
            threshold: result.threshold,
            type: result.type,
            message: result.message,
            score: result.score,
            maxScore: result.maxScore,
            cheatingScore: result.cheatingScore,
            riskLevel: result.riskLevel,
          });
        }
      } catch (err) {
        console.warn("violation handler error:", err.message);
        if (typeof ack === "function") {
          ack({ ignored: true, reason: "server_error" });
        }
      }
    });

    // ── Legacy proctorEvent relay (kept for backwards compatibility) ─────────
    socket.on("proctorEvent", async (data = {}) => {
      if (user.role !== "student" || !data.examId) return;

      try {
        const exam = await Exam.findById(data.examId);
        if (!exam || !isAssignedTo(user, exam)) return;

        const safePayload = {
          ...data,
          studentId: user._id,
          studentName: user.name,
          timestamp: Date.now(),
          serverTime: new Date().toISOString(),
        };

        io.to(`exam:${data.examId}:proctors`)
          .to("admins")
          .emit("proctorEvent", safePayload);
      } catch (e) {
        console.warn("proctorEvent error:", e.message);
      }
    });

    // ── Webcam frame relay (live only, never persisted) ──────────────────────
    socket.on("webcamFrame", async (data = {}) => {
      if (user.role !== "student") return;

      const { examId, frame } = data;
      if (!examId || !frame) return;

      try {
        const exam = await Exam.findById(examId);
        if (!exam || !isAssignedTo(user, exam)) return;

        io.to(`exam:${examId}:proctors`)
          .to("admins")
          .emit("webcamFrame", {
            studentId: user._id,
            examId,
            frame,
            studentName: user.name,
            timestamp: Date.now(),
          });
      } catch (e) {
        console.warn("webcamFrame error:", e.message);
      }
    });

    // ── Chat (room membership required) ──────────────────────────────────────
    socket.on("examChat", (data = {}) => {
      if (!data.examId) return;
      const room = `exam-chat-${data.examId}`;
      if (!socket.rooms.has(room)) return;

      io.to(room).emit("examChat", {
        examId: data.examId,
        message: data.message,
        clientMsgId: data.clientMsgId,
        senderId: user._id,
        senderName: user.name,
        senderRole: user.role,
        timestamp: Date.now(),
      });
    });

    // ── Session lifecycle ─────────────────────────────────────────────────────
    socket.on("sessionStarted", async (data = {}) => {
      if (user.role !== "student" || !data.examId) return;
      try {
        const exam = await Exam.findById(data.examId);
        if (!exam || !isAssignedTo(user, exam)) return;

        const payload = {
          examId: data.examId,
          studentId: user._id,
          studentName: user.name,
          maxViolations: exam.maxViolations ?? 3,
          timestamp: Date.now(),
        };

        io.to(`exam:${data.examId}:proctors`)
          .to("admins")
          .emit("sessionStarted", payload);
      } catch (e) {
        console.warn("sessionStarted error:", e.message);
      }
    });

    socket.on("sessionEnded", async (data = {}) => {
      if (user.role !== "student" || !data.examId) return;
      try {
        const exam = await Exam.findById(data.examId);
        if (!exam || !isAssignedTo(user, exam)) return;

        const payload = {
          examId: data.examId,
          studentId: user._id,
          studentName: user.name,
          timestamp: Date.now(),
        };

        io.to(`exam:${data.examId}:proctors`)
          .to("admins")
          .emit("sessionEnded", payload);
      } catch (e) {
        console.warn("sessionEnded error:", e.message);
      }
    });

    // ── Dashboard stats (per staff socket, scoped to their exams) ─────────────
    socket.on("requestDashboardStats", async () => {
      if (user.role === "student") return;
      await broadcastStatsToSocket(io, socket, user);
    });

    socket.on("disconnect", () => {
      console.log(`Socket disconnected: ${socket.id} [${user.role}]`);
    });
  });

  // Periodic stats broadcast (every 15 s) to each connected staff socket
  const statsInterval = setInterval(async () => {
    try {
      const sockets = await io.fetchSockets();
      for (const s of sockets) {
        if (s.data.user && s.data.user.role !== "student") {
          broadcastStatsToSocket(io, s, s.data.user).catch(() => {});
        }
      }
    } catch {
      // ignore during shutdown
    }
  }, 15000);
  if (typeof statsInterval.unref === "function") {
    statsInterval.unref();
  }

  return io;
};

/**
 * Compute and emit dashboardStats scoped to a single staff socket.
 * Admins see all; proctors see only their own exams.
 */
async function broadcastStatsToSocket(io, socket, user) {
  try {
    let examFilter = {};
    if (user.role === "proctor") {
      const myExams = await Exam.find({ createdBy: user._id }, "_id").lean();
      const myExamIds = myExams.map((e) => e._id);
      examFilter = { examId: { $in: myExamIds } };
    }

    const [activeSessionsCount, sessions, activeAttempts] = await Promise.all([
      ExamSession.countDocuments({ status: "active", ...examFilter }),
      ExamSession.find({ status: "active", ...examFilter })
        .populate("studentId", "name email")
        .populate("examId", "title maxViolations")
        .limit(20)
        .lean(),
      Attempt.find({ status: "active", ...examFilter })
        .select("studentId examId violationCount cheatingScore")
        .lean(),
    ]);

    const attemptMap = new Map(
      activeAttempts.map((a) => [
        `${a.studentId.toString()}:${a.examId.toString()}`,
        a,
      ])
    );

    const enrichedSessions = sessions.map((s) => {
      const key = `${s.studentId?._id?.toString() || s.studentId}:${s.examId?._id?.toString() || s.examId}`;
      const att = attemptMap.get(key);
      return {
        ...s,
        violationCount: att?.violationCount ?? s.warnings ?? 0,
        maxViolations: s.examId?.maxViolations ?? 3,
        cheatingScore: att?.cheatingScore ?? s.cheatingScore ?? 0,
      };
    });

    socket.emit("dashboardStats", {
      activeStudents: activeSessionsCount,
      examsRunning: enrichedSessions.length,
      warnings: enrichedSessions.reduce(
        (s, x) => s + (x.violationCount || 0),
        0
      ),
      suspiciousActivities: enrichedSessions.reduce(
        (s, x) => s + (x.cheatingScore || 0),
        0
      ),
      sessions: enrichedSessions,
    });
  } catch (e) {
    console.warn("dashboardStats broadcast failed", e.message);
  }
}

export default initSocket;
