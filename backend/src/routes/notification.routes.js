import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { notificationLimiter } from "../middlewares/rateLimit.middleware.js";
import { asyncHandler } from "../middlewares/error.middleware.js";
import {
  getMyNotifications,
  markRead,
  markAllRead,
} from "../controllers/notification.controller.js";

const router = Router();

/**
 * @swagger
 * /api/notifications:
 *   get:
 *     summary: List the authenticated user's notifications (any role)
 *     tags: [Notifications]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Notifications with unread count }
 */
router.get("/", authenticate, notificationLimiter, asyncHandler(getMyNotifications));
router.patch("/read-all", authenticate, notificationLimiter, asyncHandler(markAllRead));
router.patch("/:id/read", authenticate, notificationLimiter, asyncHandler(markRead));

export default router;
