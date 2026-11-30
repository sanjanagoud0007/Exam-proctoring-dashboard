import jwt from "jsonwebtoken";
import User from "../models/UserModel.js";

/**
 * Verify a JWT and return the loaded user document.
 * Rejects tokens that carry a `purpose` claim (e.g. password-reset tokens).
 * Returns null if the user no longer exists in the database.
 * Throws on invalid/expired token.
 */
export const authenticateToken = async (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);

  // Reject purpose-scoped tokens (e.g. password_reset)
  if (decoded.purpose) {
    const err = new Error("Token not valid for API access");
    err.status = 401;
    throw err;
  }

  const user = await User.findById(decoded.id).select("-password");
  return user; // may be null if user was deleted
};

/**
 * Returns true when the user account is non-admin AND not yet approved.
 */
export const isPendingApproval = (user) =>
  user && user.role !== "admin" && user.approved !== true;

/**
 * Core authentication middleware.
 * Sets req.user; enforces pending-approval gate for non-admin, non-profile routes.
 */
export const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ message: "No token" });
  }

  const token = authHeader.split(" ")[1];
  try {
    const user = await authenticateToken(token);

    if (!user) {
      return res.status(401).json({ message: "User not found — token invalid" });
    }

    req.user = user;

    const isProfileRoute =
      req.path === "/profile" || req.originalUrl?.includes("/auth/profile");

    if (isPendingApproval(user) && !isProfileRoute) {
      return res.status(403).json({ message: "Account pending admin approval" });
    }

    return next();
  } catch (error) {
    const status = error.status || 401;
    return res.status(status).json({ message: error.message || "Not authorized" });
  }
};

/**
 * requireRole(...roles) — middleware factory.
 * Must be placed after protect so req.user is available.
 */
export const requireRole = (...roles) =>
  (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Not authorized" });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Requires role: ${roles.join(" or ")} (current: ${req.user.role})`,
      });
    }
    return next();
  };

// ── Convenience role guards (kept for backward-compat) ───────────────────────

export const protectAdmin = requireRole("admin");

export const protectProctor = requireRole("proctor");

export const protectAdminOrProctor = requireRole("admin", "proctor");

export const protectStudent = requireRole("student");
