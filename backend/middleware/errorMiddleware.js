export const notFound = (req, res, next) => {
  const error = new Error(`Not found — ${req.originalUrl}`);
  res.status(404);
  next(error);
};

export const errorHandler = (err, req, res, next) => {
  // Use the error's own status if set, fall back to the response status, then 500
  const statusCode =
    err.status && err.status >= 400
      ? err.status
      : res.statusCode !== 200
        ? res.statusCode
        : 500;

  const isProduction = process.env.NODE_ENV === "production";

  res.status(statusCode).json({
    // For 5xx in production return a generic message; never expose internals
    message: isProduction && statusCode >= 500
      ? "Server error"
      : err.message || "Server error",
    // Stack only in development
    ...(isProduction ? {} : { stack: err.stack }),
  });
};
