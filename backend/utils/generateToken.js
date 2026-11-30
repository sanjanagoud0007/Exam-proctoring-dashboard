import jwt from "jsonwebtoken";

/**
 * Generate a signed access JWT carrying { id, role }.
 * @param {Object} user  - Mongoose user document (must have ._id and .role)
 * @returns {string}     - signed JWT
 */
const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );
};

export default generateToken;
