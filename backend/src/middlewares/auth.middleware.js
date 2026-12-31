import jwt from "jsonwebtoken";
import prisma from "../lib/prisma.js";

const UNAUTHORIZED = { success: false, message: "Invalid or expired token" };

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
        select: { id: true, status: true, tokenVersion: true, clinicId: true },
      });
    } else if (decoded.role === "admin") {
      account = await prisma.admin.findUnique({
        where: { id: decoded.id },
        select: { id: true, tokenVersion: true, clinicId: true, isSuperAdmin: true },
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

