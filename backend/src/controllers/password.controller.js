import prisma from "../lib/prisma.js";
import bcrypt from "bcryptjs";

// Shared logic: verify the current password, store a new hash, and bump the
// token version so every previously issued token stops working.
async function changePassword(model, userId, currentPassword, newPassword, res) {
  if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
    return res.status(400).json({ success: false, message: "Current and new password are required" });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ success: false, message: "New password must be at least 8 characters" });
  }

  const account = await model.findUnique({ where: { id: userId } });
  if (!account) {
    return res.status(404).json({ success: false, message: "Account not found" });
  }

  const ok = await bcrypt.compare(currentPassword, account.password);
  if (!ok) {
    return res.status(400).json({ success: false, message: "Current password is incorrect" });
  }

  const hashed = await bcrypt.hash(newPassword, 10);
  await model.update({
    where: { id: userId },
    data: { password: hashed, tokenVersion: { increment: 1 } },
  });

  return res.status(200).json({
    success: true,
    message: "Password changed successfully. Please log in again.",
  });
}

// PUT /api/patient/password
export const changePatientPassword = async (req, res) => {
  try {
    return await changePassword(prisma.patient, req.user.id, req.body.currentPassword, req.body.newPassword, res);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PUT /api/doctor/password
export const changeDoctorPassword = async (req, res) => {
  try {
    return await changePassword(prisma.doctor, req.user.id, req.body.currentPassword, req.body.newPassword, res);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PUT /api/admin/password
export const changeAdminPassword = async (req, res) => {
  try {
    return await changePassword(prisma.admin, req.user.id, req.body.currentPassword, req.body.newPassword, res);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
