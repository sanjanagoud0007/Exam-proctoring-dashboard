import express from "express";
import {
  getAdminAnalytics,
  getExamAnalyticsDetail,
  exportExamCsv,
} from "../controllers/analyticsController.js";
import {
  protect,
  protectAdmin,
  protectAdminOrProctor,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/admin", protect, protectAdmin, getAdminAnalytics);
router.get(
  "/exam/:examId",
  protect,
  protectAdminOrProctor,
  getExamAnalyticsDetail
);
router.get(
  "/exam/:examId/export.csv",
  protect,
  protectAdminOrProctor,
  exportExamCsv
);

export default router;
