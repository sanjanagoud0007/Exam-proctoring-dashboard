import express from "express";
import { seedDatabase } from "../controllers/seedController.js";
import { protect, protectAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

// When ALLOW_SEED=true, allow open seed for first-time local setup (no admin yet).
// When ALLOW_SEED is not true, require admin auth (production-safe).
router.post("/", (req, res, next) => {
  if (process.env.ALLOW_SEED === "true") {
    return seedDatabase(req, res, next);
  }
  return protect(req, res, () => protectAdmin(req, res, () => seedDatabase(req, res, next)));
});

export default router;
