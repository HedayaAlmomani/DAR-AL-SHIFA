import { rateLimit } from "express-rate-limit";

// Allow tests (and local scripts) to disable or tune limits via env without
// touching production defaults.
const skip = () => process.env.DISABLE_RATE_LIMIT === "true";

const num = (val, fallback) => {
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

// Login / registration: protects against credential stuffing and brute force.
export const authLimiter = rateLimit({
  windowMs: num(process.env.AUTH_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  max: num(process.env.AUTH_RATE_LIMIT_MAX, 100),
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  message: { success: false, message: "Too many attempts. Please try again later." },
});

// Password reset: tighter, since each request can send an email / mutate tokens.
export const passwordResetLimiter = rateLimit({
  windowMs: num(process.env.RESET_RATE_LIMIT_WINDOW_MS, 60 * 60 * 1000),
  max: num(process.env.RESET_RATE_LIMIT_MAX, 50),
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  message: { success: false, message: "Too many requests. Please try again later." },
});

// Review submission: a write that creates persistent, public content, so we cap
// how many a single client can post in an hour.
export const reviewLimiter = rateLimit({
  windowMs: num(process.env.REVIEW_RATE_LIMIT_WINDOW_MS, 60 * 60 * 1000),
  max: num(process.env.REVIEW_RATE_LIMIT_MAX, 30),
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  message: { success: false, message: "Too many review submissions. Please try again later." },
});

// Notifications: polled by the client, so the ceiling is generous but still
// bounded to stop a runaway client or abusive caller from hammering the API.
export const notificationLimiter = rateLimit({
  windowMs: num(process.env.NOTIF_RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
  max: num(process.env.NOTIF_RATE_LIMIT_MAX, 300),
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  message: { success: false, message: "Too many requests. Please slow down." },
});
