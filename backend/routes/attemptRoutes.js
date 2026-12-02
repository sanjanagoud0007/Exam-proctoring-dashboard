import express from "express";

import {
  getAttempts,
  getExamAnalytics,
  startAttempt,
  patchAttemptAnswers,
  submitAttempt,
} from "../controllers/attemptController.js";

import {
  protect,
  protectStudent,
  protectAdminOrProctor,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/", protect, getAttempts);

router.get(
  "/analytics",
  protect,
  protectAdminOrProctor,
  getExamAnalytics
);

// Student attempt lifecycle (server-authoritative)
router.post("/:examId/start", protect, protectStudent, startAttempt);
router.patch("/:id/answers", protect, protectStudent, patchAttemptAnswers);
router.post("/:id/submit", protect, protectStudent, submitAttempt);

export default router;
