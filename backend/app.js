import express from "express";
import cors from "cors";

import authRoutes from "./routes/authRoutes.js";
import examRoutes from "./routes/examRoutes.js";
import proctorRoutes from "./routes/proctorRoutes.js";
import attemptRoutes from "./routes/attemptRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import sessionRoutes from "./routes/sessionRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import leaderboardRoutes from "./routes/leaderboardRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import recordingRoutes from "./routes/recordingRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import seedRoutes from "./routes/seedRoutes.js";

import { rateLimiter } from "./middleware/rateLimiter.js";
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";

export function createApp() {
  const app = express();

  const allowedOrigins = (
    process.env.CLIENT_ORIGIN ||
    "http://localhost:5173,https://exam-proctoring-dashboard.vercel.app"
  )
    .split(",")
    .map((origin) => origin.trim());

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );

  app.options(/.*/, cors());
  app.use(rateLimiter);
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  app.get("/api/health", (req, res) => {
    res.json({
      ok: true,
      time: new Date().toISOString(),
    });
  });

  app.use("/api/users", userRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/exams", examRoutes);
  app.use("/api/proctor", proctorRoutes);
  app.use("/api/attempts", attemptRoutes);
  app.use("/api/sessions", sessionRoutes);
  app.use("/api/analytics", analyticsRoutes);
  app.use("/api/leaderboard", leaderboardRoutes);
  app.use("/api/chat", chatRoutes);
  app.use("/api/recordings", recordingRoutes);
  app.use("/api/ai", aiRoutes);
  app.use("/api/seed", seedRoutes);

  app.get("/", (req, res) => {
    res.send("Exam Proctoring Backend Running");
  });

  app.use(notFound);
  app.use(errorHandler);

  return { app, allowedOrigins };
}

export default createApp;
