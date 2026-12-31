import prisma from "./prisma.js";
import { logger } from "./logger.js";

// Record a sensitive action to the immutable audit trail. Best-effort: an audit
// write must never break the user-facing action it describes, so failures are
// logged and swallowed. Returns the created row, or null on failure.
export const recordAudit = async ({
  actorType,
  actorId = null,
  actorName = null,
  action,
  targetType = null,
  targetId = null,
  details = null,
  clinicId = null,
}) => {
  try {
    const entry = await prisma.auditLog.create({
      data: { actorType, actorId, actorName, action, targetType, targetId, details, clinicId },
    });
    logger.info("audit", { actorType, actorId, action, targetType, targetId, clinicId });
    return entry;
  } catch (err) {
    logger.error("Failed to write audit log", { action, err });
    return null;
  }
};

export default { recordAudit };
