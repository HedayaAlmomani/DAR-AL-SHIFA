import prisma from "./prisma.js";
import { logger } from "./logger.js";

// Create an in-app notification for a recipient. Best-effort: a notification
// failure must never break the action that triggered it, so errors are logged
// and swallowed. Returns the created row, or null on failure.
export const notify = async ({ userType, userId, type, title, message, link = null, clinicId = null }) => {
  // Walk-in patients have no account, so there is no one to notify.
  if (userId == null) return null;
  try {
    const n = await prisma.notification.create({
      data: { userType, userId, type, title, message, link, clinicId },
    });
    logger.info("notification", { userType, userId, type, clinicId });
    return n;
  } catch (err) {
    logger.error("Failed to create notification", { type, err });
    return null;
  }
};

export default { notify };
