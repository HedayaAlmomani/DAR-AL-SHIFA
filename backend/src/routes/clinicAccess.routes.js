import express from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { getClinicAccessSummary } from "../controllers/subscription.controller.js";

const router = express.Router();

/**
 * @swagger
 * /api/clinic-access:
 *   get:
 *     summary: What the signed-in doctor's or admin's clinic may do right now
 *     description: Stage (TRIAL, ACTIVE, GRACE, EXPIRED, LAPSED), access level (FULL, READ_ONLY, BLOCKED) and dates.
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: Access summary }
 */
router.get("/", authenticate, getClinicAccessSummary);

export default router;
