import jwt from "jsonwebtoken";
import prisma from "../lib/prisma.js";
import { getClinicAccess } from "../lib/subscription.js";

const UNAUTHORIZED = { success: false, message: "Invalid or expired token" };

// The clinic fields needed to work out what its staff may do.
const CLINIC_ACCESS_SELECT = {
  status:       true,
  subscription: { select: { status: true, trialEndsAt: true, currentPeriodEnd: true } },
};

const pathOf = (req) => (req.originalUrl || req.url || "").split("?")[0].replace(/\/+$/, "");

// Always open to the staff of a clinic, so they can see why access is limited
// and renew: the access summary and the clinic's own Subscription page.
const ALWAYS_OPEN = [/^\/api\/clinic-access$/, /^\/api\/admin\/subscription(\/|$)/];

// Changes still allowed while a clinic is read-only: renewing, own password,
// notifications, and finishing visits that were already booked.
const READ_ONLY_WRITES = [
  ...ALWAYS_OPEN,
  /^\/api\/(admin|doctor)\/password$/,
  /^\/api\/notifications(\/|$)/,
  /^\/api\/doctor\/appointments\/\d+\/(status|notes|complete|no-show)$/,
];

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const ACCESS_MESSAGES = {
  NO_SUBSCRIPTION:  "This clinic has no subscription, so its account is read-only. Please contact Dar Al Shifa support.",
  TRIAL_ENDED:      "Your clinic's free trial has ended, so the account is read-only. A clinic admin can choose a plan under Subscription.",
  EXPIRED:          "Your clinic's subscription has ended, so the account is read-only. A clinic admin can renew it under Subscription.",
  LAPSED:           "Your clinic's subscription ended more than 30 days ago. A clinic admin can renew it under Subscription.",
  CLINIC_SUSPENDED: "This clinic has been suspended. Please contact Dar Al Shifa support.",
};

// Returns the 402 body when the request is not allowed for the clinic's
// current access level, or null when it may go ahead.
export const clinicAccessDenial = (access, method, path) => {
  if (!access || access.access === "FULL") return null;
  if (ALWAYS_OPEN.some((re) => re.test(path))) return null;
  if (access.access === "READ_ONLY" && (READ_METHODS.has(method) || READ_ONLY_WRITES.some((re) => re.test(path)))) {
    return null;
  }
  return {
    success: false,
    code:    access.access === "BLOCKED" ? "CLINIC_BLOCKED" : "CLINIC_READ_ONLY",
    reason:  access.reason,
    message: ACCESS_MESSAGES[access.reason] ?? ACCESS_MESSAGES.EXPIRED,
  };
};

export const authenticate = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Access denied. No token provided."
    });
  }

  const token = authHeader.split(" ")[1];

  try {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      console.error("JWT_SECRET is not set");
      return res.status(500).json({
        success: false,
        message: "Internal server error"
      });
    }

    const decoded = jwt.verify(token, jwtSecret);

    // Re-check the account on every request so a suspension or a password
    // change takes effect immediately, instead of staying valid for the full
    // 7-day token lifetime.
    let account = null;
    if (decoded.role === "patient") {
      account = await prisma.patient.findUnique({
        where: { id: decoded.id },
        select: { id: true, status: true, tokenVersion: true },
      });
    } else if (decoded.role === "doctor") {
      account = await prisma.doctor.findUnique({
        where: { id: decoded.id },
        select: { id: true, status: true, tokenVersion: true, clinicId: true, clinic: { select: CLINIC_ACCESS_SELECT } },
      });
    } else if (decoded.role === "admin") {
      account = await prisma.admin.findUnique({
        where: { id: decoded.id },
        select: { id: true, tokenVersion: true, clinicId: true, isSuperAdmin: true, clinic: { select: CLINIC_ACCESS_SELECT } },
      });
    } else {
      return res.status(401).json(UNAUTHORIZED);
    }

    if (!account) {
      return res.status(401).json(UNAUTHORIZED);
    }

    // A deleted (anonymized) account is treated as gone: its tokens are invalid.
    if (account.status === "DELETED") {
      return res.status(401).json(UNAUTHORIZED);
    }

    if (account.status === "SUSPENDED") {
      return res.status(403).json({
        success: false,
        message: "Your account has been suspended. Please contact support.",
      });
    }

    // Tokens issued before a password change carry an older version and are
    // rejected. Legacy tokens without a version claim are left untouched.
    if (typeof decoded.tv === "number" && decoded.tv !== account.tokenVersion) {
      return res.status(401).json({
        success: false,
        message: "Session expired. Please log in again.",
      });
    }

    // Derive tenant context from the authenticated account (the DB), never from
    // the request. clinicId is undefined for patients (global accounts).
    req.user = {
      ...decoded,
      clinicId:     account.clinicId ?? null,
      isSuperAdmin: account.isSuperAdmin === true,
    };

    // Clinic staff: what their clinic's subscription allows right now.
    // Platform admins and patients are never limited by a clinic's plan.
    if (account.clinic && account.isSuperAdmin !== true) {
      req.clinicAccess = getClinicAccess(account.clinic, account.clinic.subscription);
      const denial = clinicAccessDenial(req.clinicAccess, req.method, pathOf(req));
      if (denial) return res.status(402).json(denial);
    }
    next();
  } catch (err) {
    return res.status(401).json(UNAUTHORIZED);
  }
};

export const authorizeDoctor = (req, res, next) => {
  if (req.user.role !== "doctor") {
    return res.status(403).json({
      success: false,
      message: "Access denied. Doctors only."
    });
  }
  next();
};

// ← NEW
export const authorizeAdmin = (req, res, next) => {
  if (req.user.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Access denied. Admins only."
    });
  }
  next();
};

export const authorizePatient = (req, res, next) => {
  if (req.user.role !== "patient") {
    return res.status(403).json({
      success: false,
      message: "Access denied. Patients only."
    });
  }
  next();
};

// Platform-owner only: managing clinics, creating tenant admins, cross-tenant
// views. A tenant admin (clinic-scoped) is rejected here.
export const authorizeSuperAdmin = (req, res, next) => {
  if (req.user.role !== "admin" || req.user.isSuperAdmin !== true) {
    return res.status(403).json({
      success: false,
      message: "Access denied. Platform administrators only."
    });
  }
  next();
};

