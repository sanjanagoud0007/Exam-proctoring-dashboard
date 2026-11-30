import express from "express";
import { seedDatabase } from "../controllers/seedController.js";
import { protect, protectAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

/**
 * Seed endpoint security:
 *  - development + ALLOW_SEED=true  → open (no auth needed for first-time setup)
 *  - anything else                  → requires admin JWT (protects production)
 */
router.post("/", (req, res, next) => {
  const isDev = process.env.NODE_ENV === "development";
  const seedAllowed = process.env.ALLOW_SEED === "true";

  if (isDev && seedAllowed) {
    return seedDatabase(req, res, next);
  }

  // In production or when ALLOW_SEED is not explicitly "true", require admin auth
  return protect(req, res, () =>
    protectAdmin(req, res, () => seedDatabase(req, res, next))
  );
});

export default router;
