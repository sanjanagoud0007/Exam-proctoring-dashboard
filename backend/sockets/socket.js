import { Server } from "socket.io";
import ExamSession from "../models/ExamSessionModel.js";
import Exam from "../models/ExamModel.js";
import { authenticateToken } from "../middleware/authMiddleware.js";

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
        // Join per-exam proctor rooms for exams this proctor owns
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

    socket.on("joinExamChat", async ({ examId }) => {
      if (!examId) return;
      try {
        const exam = await Exam.findById(examId);
        if (!exam) return;

        const isOwner = exam.createdBy.toString() === user._id.toString();
        const isAssigned = exam.assignedStudents?.some(
          (id) => id.toString() === user._id.toString()
        );
        const isAdmin = user.role === "admin";

        if (isAdmin || isOwner || isAssigned) {
          socket.join(`exam-chat-${examId}`);
        }
      } catch (e) {
        console.warn("joinExamChat error:", e.message);
      }
    });

    // ── Student violation report ─────────────────────────────────────────────
    socket.on("violation", async ({ attemptId, type, message }, ack) => {
      if (user.role !== "student") return;
      // The violation engine (Module 4) will be wired here.
      // For now forward to exam staff (identity comes from token).
      const payload = {
        studentId: user._id,
        studentName: user.name,
        type,
        message,
        attemptId,
        timestamp: Date.now(),
        serverTime: new Date().toISOString(),
      };
      io.to("staff").emit("proctorEvent", payload);
      io.to("admins").emit("proctorEvent", payload);
      if (typeof ack === "function") ack({ received: true });
    });

    // ── Student proctoring event (generic, REST fallback mirror) ─────────────
    socket.on("proctorEvent", async (data) => {
      if (user.role !== "student") return;

      // Verify the student is assigned to this exam before forwarding
      try {
        const exam = await Exam.findById(data.examId);
        if (!exam) return;
        const assigned = exam.assignedStudents?.some(
          (id) => id.toString() === user._id.toString()
        );
        if (!assigned) return;

        const safePayload = {
          ...data,
          studentId: user._id,       // override any spoofed id
          studentName: user.name,
          timestamp: Date.now(),
          serverTime: new Date().toISOString(),
        };

        // Emit ONCE to exam-scoped proctor room + admins (not global broadcast)
        io.to(`exam:${data.examId}:proctors`).emit("proctorEvent", safePayload);
        io.to("admins").emit("proctorEvent", safePayload);
      } catch (e) {
        console.warn("proctorEvent error:", e.message);
      }
    });

    // ── Webcam frame relay ────────────────────────────────────────────────────
    socket.on("webcamFrame", async (data) => {
      if (user.role !== "student") return;

      const { examId, frame, studentName } = data;
      if (!examId || !frame) return;

      try {
        const exam = await Exam.findById(examId);
        if (!exam) return;
        const assigned = exam.assignedStudents?.some(
          (id) => id.toString() === user._id.toString()
        );
        if (!assigned) return;

        // Stream live to exam staff only — do NOT persist the frame (privacy NFR)
        io.to(`exam:${examId}:proctors`).emit("webcamFrame", {
          studentId: user._id,
          examId,
          frame,
          studentName: user.name,
          timestamp: Date.now(),
        });
        io.to("admins").emit("webcamFrame", {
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

    // ── Chat ─────────────────────────────────────────────────────────────────
    socket.on("examChat", (data) => {
      // Only emit if user has joined the room (enforced above in joinExamChat)
      io.to(`exam-chat-${data.examId}`).emit("examChat", {
        ...data,
        senderId: user._id,
        senderName: user.name,
        timestamp: Date.now(),
      });
    });

    // ── Session lifecycle ─────────────────────────────────────────────────────
    socket.on("sessionStarted", async (data) => {
      if (user.role !== "student") return;
      const payload = {
        ...data,
        studentId: user._id,
        studentName: user.name,
        timestamp: Date.now(),
      };
      try {
        const exam = await Exam.findById(data.examId);
        if (exam) {
          io.to(`exam:${data.examId}:proctors`).emit("sessionStarted", payload);
          io.to("admins").emit("sessionStarted", payload);
        }
      } catch (e) {
        console.warn("sessionStarted error:", e.message);
      }
      broadcastStatsToSocket(io, socket, user);
    });

    socket.on("sessionEnded", async (data) => {
      if (user.role !== "student") return;
      const payload = {
        ...data,
        studentId: user._id,
        studentName: user.name,
        timestamp: Date.now(),
      };
      try {
        const exam = await Exam.findById(data.examId);
        if (exam) {
          io.to(`exam:${data.examId}:proctors`).emit("sessionEnded", payload);
          io.to("admins").emit("sessionEnded", payload);
        }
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
  setInterval(async () => {
    const sockets = await io.fetchSockets();
    for (const s of sockets) {
      if (s.data.user && s.data.user.role !== "student") {
        broadcastStatsToSocket(io, s, s.data.user).catch(() => {});
      }
    }
  }, 15000);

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

    const activeSessions = await ExamSession.countDocuments({
      status: "active",
      ...examFilter,
    });
    const sessions = await ExamSession.find({
      status: "active",
      ...examFilter,
    })
      .populate("studentId", "name email")
      .populate("examId", "title")
      .limit(20);

    socket.emit("dashboardStats", {
      activeStudents: activeSessions,
      examsRunning: sessions.length,
      warnings: sessions.reduce((s, x) => s + (x.warnings || 0), 0),
      suspiciousActivities: sessions.reduce(
        (s, x) => s + (x.cheatingScore || 0),
        0
      ),
      sessions,
    });
  } catch (e) {
    console.warn("dashboardStats broadcast failed", e.message);
  }
}

export default initSocket;
