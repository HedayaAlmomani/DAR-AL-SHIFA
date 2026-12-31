import { Router } from "express";
import { authenticate, authorizePatient } from "../middlewares/auth.middleware.js";
import { getPaymentByAppointment, getMyPayments, refundPayment } from "../controllers/payment.controller.js";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Payments
 *   description: Patient payment history (payments are made at the clinic)
 */

// POST /api/payments (online card payment) was removed: patients pay at the clinic and the
// doctor records the payment when completing the visit. History and refund endpoints remain.

/**
 * @swagger
 * /api/payments/my:
 *   get:
 *     summary: Get all payments for logged in patient
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of payments
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 payments:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: integer
 *                       appointmentId:
 *                         type: integer
 *                       amount:
 *                         type: number
 *                       cardLast4:
 *                         type: string
 *                       status:
 *                         type: string
 *                       paidAt:
 *                         type: string
 *       401:
 *         description: Unauthorized
 */
router.get("/my", authenticate, authorizePatient, getMyPayments);

/**
 * @swagger
 * /api/payments/appointment/{appointmentId}:
 *   get:
 *     summary: Get payment for a specific appointment
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: appointmentId
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
 *     responses:
 *       200:
 *         description: Payment details returned
 *       404:
 *         description: Payment not found
 *       401:
 *         description: Unauthorized
 */
router.get("/appointment/:appointmentId", authenticate, authorizePatient, getPaymentByAppointment);

/**
 * @swagger
 * /api/payments/{id}/refund:
 *   delete:
 *     summary: Refund a payment
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         example: 1
 *     responses:
 *       200:
 *         description: Payment refunded successfully
 *       404:
 *         description: Payment not found
 *       401:
 *         description: Unauthorized
 */
router.delete("/:id/refund", authenticate, authorizePatient, refundPayment);

export default router;