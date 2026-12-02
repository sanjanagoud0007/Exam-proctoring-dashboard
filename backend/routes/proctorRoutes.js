import express from "express";
import {
  createLog,
  getLogs,
  getMyLogs,
} from "../controllers/proctorController.js";
import {
  protect,
  protectStudent,
  protectAdminOrProctor,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/", protect, createLog);
router.get("/mine", protect, protectStudent, getMyLogs);
router.get("/", protect, protectAdminOrProctor, getLogs);

export default router;
