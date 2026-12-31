import prisma from "../lib/prisma.js";

// Map the JWT role to the Notification.userType stored on each row.
const userTypeFromRole = (role) =>
  role === "doctor" ? "DOCTOR" : role === "admin" ? "ADMIN" : "PATIENT";

// GET /api/notifications?page=1&limit=20
export const getMyNotifications = async (req, res) => {
  const userType = userTypeFromRole(req.user.role);
  const userId   = req.user.id;

  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 50);
  const page  = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const skip  = (page - 1) * limit;

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where:   { userType, userId },
      orderBy: { createdAt: "desc" },
      skip,
      take:    limit,
    }),
    prisma.notification.count({ where: { userType, userId } }),
    prisma.notification.count({ where: { userType, userId, isRead: false } }),
  ]);

  return res.status(200).json({
    success:       true,
    unreadCount,
    notifications,
    pagination: {
      page,
      limit,
      total,
      hasMore: skip + notifications.length < total,
    },
  });
};

// PATCH /api/notifications/:id/read
export const markRead = async (req, res) => {
  const id = parseInt(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: "Invalid notification ID" });
  }

  const userType = userTypeFromRole(req.user.role);
  // Scope the update to the caller's own notifications so one user can never
  // mark another user's notification as read.
  const result = await prisma.notification.updateMany({
    where: { id, userType, userId: req.user.id },
    data:  { isRead: true },
  });

  if (result.count === 0) {
    return res.status(404).json({ success: false, message: "Notification not found" });
  }
  return res.status(200).json({ success: true, message: "Notification marked as read" });
};

// PATCH /api/notifications/read-all
export const markAllRead = async (req, res) => {
  const userType = userTypeFromRole(req.user.role);
  const result = await prisma.notification.updateMany({
    where: { userType, userId: req.user.id, isRead: false },
    data:  { isRead: true },
  });
  return res.status(200).json({ success: true, message: "All notifications marked as read", updated: result.count });
};
