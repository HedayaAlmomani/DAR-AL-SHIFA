import express from "express";
import { getPublicPlans } from "../controllers/subscription.controller.js";

const router = express.Router();

/**
 * @swagger
 * /api/plans:
 *   get:
 *     summary: Subscription plans clinics can choose
 *     tags: [Subscriptions]
 *     responses:
 *       200:
 *         description: Active plans (prices in fils; null = on request; maxDoctors null = custom limit) and trial length
 */
router.get("/", getPublicPlans);

export default router;
