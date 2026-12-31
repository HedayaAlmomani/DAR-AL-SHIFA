import { Router } from "express";
import { authenticate, authorizePatient } from "../middlewares/auth.middleware.js";
import { reviewLimiter } from "../middlewares/rateLimit.middleware.js";
import { asyncHandler } from "../middlewares/error.middleware.js";
import {
  submitReview,
  getDoctorReviews,
  getReviewEligibility,
} from "../controllers/review.controller.js";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Reviews
 *   description: Real doctor reviews from patients who completed an appointment
 */

/**
 * @swagger
 * /api/reviews:
 *   post:
 *     summary: Submit a review for a doctor (only after a completed appointment)
 *     tags: [Reviews]
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       201: { description: Review submitted }
 *       403: { description: No completed appointment with this doctor }
 *       409: { description: Already reviewed this doctor }
 */
router.post("/", authenticate, reviewLimiter, authorizePatient, asyncHandler(submitReview));

/**
 * @swagger
 * /api/reviews/doctor/{doctorId}:
 *   get:
 *     summary: Public reviews and average rating for a doctor
 *     tags: [Reviews]
 */
router.get("/doctor/:doctorId", asyncHandler(getDoctorReviews));
router.get("/doctor/:doctorId/eligibility", authenticate, authorizePatient, asyncHandler(getReviewEligibility));

export default router;
