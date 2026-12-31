import express from "express";
import { authenticate, authorizeAdmin, authorizeSuperAdmin } from "../middlewares/auth.middleware.js";
import {
  changeTrialPlan,
  getMySubscription,
  requestActivation,
  withdrawRequest,
} from "../controllers/subscription.controller.js";
import {
  activateSubscription,
  createPlan,
  deletePlan,
  getClinic,
  listClinics,
  listPlans,
  updateClinicStatus,
  updatePlan,
  updateSubscription,
} from "../controllers/platform.controller.js";

// Mounted at /api/admin next to admin.routes.js.
const router = express.Router();
const clinicAdmin = [authenticate, authorizeAdmin];
const platformAdmin = [authenticate, authorizeSuperAdmin];

/**
 * @swagger
 * tags:
 *   name: Subscriptions
 *   description: Plans, clinic subscriptions and licences
 */

/**
 * @swagger
 * /api/admin/subscription:
 *   get:
 *     summary: The signed-in clinic admin's subscription, seats, plans and history
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: Subscription summary }
 *       400: { description: Platform admins have no clinic subscription }
 */
router.get("/subscription", clinicAdmin, getMySubscription);

/**
 * @swagger
 * /api/admin/subscription/plan:
 *   patch:
 *     summary: Switch plan during the free trial
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { planCode: { type: string } } }
 *     responses:
 *       200: { description: Plan switched }
 *       409: { description: Not in trial, or more active doctors than the plan allows }
 */
router.patch("/subscription/plan", clinicAdmin, changeTrialPlan);

/**
 * @swagger
 * /api/admin/subscription/request:
 *   post:
 *     summary: Ask to activate, renew or change the plan
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               planCode:     { type: string }
 *               billingCycle: { type: string, enum: [MONTHLY, YEARLY] }
 *               note:         { type: string }
 *     responses:
 *       200: { description: Request recorded; platform admins notified }
 *   delete:
 *     summary: Withdraw the pending request
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: Request withdrawn }
 */
router.post("/subscription/request", clinicAdmin, requestActivation);
router.delete("/subscription/request", clinicAdmin, withdrawRequest);

/**
 * @swagger
 * /api/admin/plans:
 *   get:
 *     summary: All plans with how many clinics use them (platform admins)
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: Plans }
 *   post:
 *     summary: Create a plan (platform admins)
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               code:          { type: string }
 *               name:          { type: string }
 *               nameAr:        { type: string }
 *               description:   { type: string }
 *               descriptionAr: { type: string }
 *               maxDoctors:    { type: integer, nullable: true, description: "null = custom limit per clinic" }
 *               monthlyPrice:  { type: number, nullable: true, description: "JOD; null = on request" }
 *               yearlyPrice:   { type: number, nullable: true }
 *               isActive:      { type: boolean }
 *               sortOrder:     { type: integer }
 *     responses:
 *       201: { description: Plan created }
 *       409: { description: Code already used }
 */
router.get("/plans", platformAdmin, listPlans);
router.post("/plans", platformAdmin, createPlan);

/**
 * @swagger
 * /api/admin/plans/{id}:
 *   patch:
 *     summary: Edit a plan (platform admins; the code cannot change)
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Plan updated }
 *   delete:
 *     summary: Delete a plan no clinic uses (platform admins)
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Deleted }
 *       409: { description: Plan in use; hide it instead }
 */
router.patch("/plans/:id", platformAdmin, updatePlan);
router.delete("/plans/:id", platformAdmin, deletePlan);

/**
 * @swagger
 * /api/admin/clinics:
 *   get:
 *     summary: Every clinic with its subscription, access and seat use (platform admins)
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200: { description: Clinics }
 */
router.get("/clinics", platformAdmin, listClinics);

/**
 * @swagger
 * /api/admin/clinics/{id}:
 *   get:
 *     summary: One clinic with its subscription history (platform admins)
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     responses:
 *       200: { description: Clinic }
 */
router.get("/clinics/:id", platformAdmin, getClinic);

/**
 * @swagger
 * /api/admin/clinics/{id}/status:
 *   patch:
 *     summary: Approve, suspend or reactivate a clinic (platform admins)
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema: { type: object, properties: { status: { type: string, enum: [ACTIVE, SUSPENDED] } } }
 *     responses:
 *       200: { description: Status changed }
 */
router.patch("/clinics/:id/status", platformAdmin, updateClinicStatus);

/**
 * @swagger
 * /api/admin/clinics/{id}/subscription:
 *   patch:
 *     summary: Change a clinic's plan, doctor limit, billing cycle or end dates (platform admins)
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               planCode:         { type: string }
 *               doctorLimit:      { type: integer, nullable: true }
 *               billingCycle:     { type: string, enum: [MONTHLY, YEARLY] }
 *               trialEndsAt:      { type: string, format: date-time }
 *               currentPeriodEnd: { type: string, format: date-time, nullable: true }
 *     responses:
 *       200: { description: Updated (overLimit true if more doctors are active than the new limit) }
 */
router.patch("/clinics/:id/subscription", platformAdmin, updateSubscription);

/**
 * @swagger
 * /api/admin/clinics/{id}/subscription/activate:
 *   post:
 *     summary: Record a payment and activate or renew a clinic's subscription (platform admins)
 *     tags: [Subscriptions]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: integer } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               planCode:      { type: string }
 *               billingCycle:  { type: string, enum: [MONTHLY, YEARLY] }
 *               doctorLimit:   { type: integer, nullable: true }
 *               amount:        { type: number, description: JOD }
 *               paymentMethod: { type: string, enum: [BANK_TRANSFER, CLIQ, CASH, CARD, OTHER] }
 *               paymentRef:    { type: string }
 *     responses:
 *       200: { description: "Active for one month or year from the start: the end of the current period or free trial, otherwise today" }
 */
router.post("/clinics/:id/subscription/activate", platformAdmin, activateSubscription);

export default router;
