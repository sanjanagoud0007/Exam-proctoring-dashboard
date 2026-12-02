import express from "express";
import {
  createLog,
  getLogs,
  getMyLogs,
  interveneCandidate,
} from "../controllers/proctorController.js";
import {
  protect,
  protectStudent,
  protectAdminOrProctor,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/", protect, createLog);
router.post("/intervene", protect, protectAdminOrProctor, interveneCandidate);
router.get("/mine", protect, protectStudent, getMyLogs);
router.get("/", protect, protectAdminOrProctor, getLogs);

export default router;
