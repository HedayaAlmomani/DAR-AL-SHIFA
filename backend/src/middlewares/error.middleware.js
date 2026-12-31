import { logger } from "../lib/logger.js";

// Wrap an async route handler so a rejected promise is routed to the central
// error handler instead of crashing the process with an unhandled rejection.
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// 404 for any unmatched route, in the same JSON envelope the API uses elsewhere.
export const notFound = (req, res) =>
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });

// Centralized error handler. Logs the full error server-side, but returns a
// safe, consistent envelope to the client. Internal details (messages, stacks,
// query text) are never exposed for 5xx errors.
export const errorHandler = (err, req, res, _next) => {
  const status = err.status || err.statusCode || 500;

  logger.error("Unhandled request error", {
    method: req?.method,
    path:   req?.originalUrl,
    status,
    err,
  });

  // For client errors (explicit 4xx) the message is meaningful and safe to
  // return; for anything 5xx we return a generic message.
  const message = status >= 400 && status < 500 && err.message
    ? err.message
    : "Internal server error";

  const body = { success: false, message };
  if (Array.isArray(err.errors)) body.errors = err.errors;
  res.status(status).json(body);
};

export default { asyncHandler, notFound, errorHandler };
