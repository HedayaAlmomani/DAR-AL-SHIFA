import prisma from "../lib/prisma.js";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { sendEmail } from "../lib/email.js";

const RESET_WINDOW_MS = 60 * 60 * 1000; // 1 hour

// Look up an account (patient first, then doctor) by email.
async function findAccountByEmail(email) {
  const patient = await prisma.patient.findUnique({ where: { email } });
  if (patient) return { kind: "patient", account: patient };
  const doctor = await prisma.doctor.findUnique({ where: { email } });
  if (doctor) return { kind: "doctor", account: doctor };
  return null;
}

// POST /api/auth/forgot-password
export const forgotPassword = async (req, res) => {
  const { email } = req.body;

  if (typeof email !== "string" || !email.trim()) {
    return res.status(400).json({ success: false, message: "A valid email is required" });
  }

  try {
    const found = await findAccountByEmail(email);

    // Always return success even if the email is unknown (avoid user enumeration).
    if (!found) {
      return res.status(200).json({
        success: true,
        message: "If this email is registered you will receive a reset link",
      });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenExpiry = new Date(Date.now() + RESET_WINDOW_MS);

    const model = found.kind === "patient" ? prisma.patient : prisma.doctor;
    await model.update({
      where: { id: found.account.id },
      data: { resetToken, resetTokenExpiry },
    });

    const resetUrl = `${process.env.FRONTEND_URL}/forgot-password/reset?token=${resetToken}`;

    await sendEmail({
      to: email,
      subject: "Dar Al Shifa — Password Reset Request",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #2563eb;">Reset Your Password</h2>
          <p>Hi ${found.account.firstName},</p>
          <p>We received a request to reset your Dar Al Shifa password.</p>
          <p>Click the button below to reset your password.
             This link expires in <strong>1 hour</strong>.
          </p>
          <a href="${resetUrl}"
             style="display: inline-block; background: #2563eb; color: white;
                    padding: 12px 24px; border-radius: 8px; text-decoration: none;
                    font-weight: bold; margin: 16px 0;">
            Reset Password
          </a>
          <p>If you didn't request this, please ignore this email.</p>
          <p>The Dar Al Shifa Team</p>
        </div>
      `,
    });

    return res.status(200).json({
      success: true,
      message: "If this email is registered you will receive a reset link",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// POST /api/auth/reset-password
export const resetPassword = async (req, res) => {
  const { token, password } = req.body;

  // SECURITY: the token must be a plain string. Accepting any other type lets a
  // crafted filter object (e.g. { "contains": "" }) match an arbitrary account.
  if (typeof token !== "string" || typeof password !== "string") {
    return res.status(400).json({
      success: false,
      message: "Token and password are required",
    });
  }

  if (password.length < 8) {
    return res.status(400).json({
      success: false,
      message: "Password must be at least 8 characters",
    });
  }

  try {
    const where = { resetToken: token, resetTokenExpiry: { gt: new Date() } };

    let kind = "patient";
    let account = await prisma.patient.findFirst({ where });
    if (!account) {
      account = await prisma.doctor.findFirst({ where });
      kind = "doctor";
    }

    if (!account) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired reset token",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const model = kind === "patient" ? prisma.patient : prisma.doctor;

    await model.update({
      where: { id: account.id },
      data: {
        password: hashedPassword,
        resetToken: null,
        resetTokenExpiry: null,
        tokenVersion: { increment: 1 }, // invalidate any existing sessions
      },
    });

    return res.status(200).json({
      success: true,
      message: "Password reset successfully",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
