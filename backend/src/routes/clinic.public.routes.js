import express from "express";
import { body } from "express-validator";
import { getPublicClinic, getPublicClinics } from "../controllers/clinic.controller.js";
import { getJoinableClinic, registerClinic } from "../controllers/subscription.controller.js";
import { authLimiter } from "../middlewares/rateLimit.middleware.js";
import validate from "../middlewares/validate.middleware.js";

const router = express.Router();

const PHONE_RE = /^\+?[0-9][0-9 ()-]{6,19}$/;

const registerValidation = [
  body("clinicName").isString().trim().isLength({ min: 2, max: 100 }).withMessage("Clinic name must be 2–100 characters"),
  body("clinicNameAr").optional({ values: "falsy" }).isString().trim().isLength({ max: 100 }).withMessage("Arabic name must be 100 characters or fewer"),
  body("city").isString().notEmpty().withMessage("Please choose a city in Jordan"),
  body("address").optional({ values: "falsy" }).isString().trim().isLength({ max: 200 }).withMessage("Address must be 200 characters or fewer"),
  body("clinicPhone").isString().trim().matches(PHONE_RE).withMessage("Enter a valid clinic phone number"),
  body("clinicEmail").optional({ values: "falsy" }).isEmail().withMessage("Enter a valid clinic email"),
  body("firstName").isString().trim().isLength({ min: 1, max: 50 }).withMessage("First name is required"),
  body("lastName").isString().trim().isLength({ min: 1, max: 50 }).withMessage("Last name is required"),
  body("email").isEmail().withMessage("Valid email is required"),
  body("password")
    .isString()
    .isLength({ min: 8 }).withMessage("Password must be at least 8 characters")
    .matches(/\d/).withMessage("Password must contain at least one number"),
  body("planCode").isString().notEmpty().withMessage("Please choose a plan"),
];

/**
 * @swagger
 * /api/clinics/register:
 *   post:
 *     summary: Register a clinic with a 14-day free trial
 *     description: >
 *       Creates the clinic (PENDING until a platform admin approves it), its first
 *       admin account and a trial subscription on the chosen plan, and signs the
 *       admin in (same response as admin login).
 *     tags: [Clinics]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [clinicName, city, clinicPhone, firstName, lastName, email, password, planCode]
 *             properties:
 *               clinicName:   { type: string, example: Al Noor Clinic }
 *               clinicNameAr: { type: string }
 *               city:         { type: string, example: Amman }
 *               address:      { type: string }
 *               clinicPhone:  { type: string, example: "+962 6 555 0100" }
 *               clinicEmail:  { type: string }
 *               firstName:    { type: string }
 *               lastName:     { type: string }
 *               email:        { type: string }
 *               password:     { type: string }
 *               planCode:     { type: string, example: starter }
 *               billingCycle: { type: string, enum: [MONTHLY, YEARLY] }
 *     responses:
 *       201: { description: Clinic registered; token and admin returned }
 *       400: { description: Validation error }
 *       409: { description: Email already registered }
 */
router.post("/register", authLimiter, registerValidation, validate, registerClinic);

/**
 * @swagger
 * /api/clinics/join/{slug}:
 *   get:
 *     summary: The clinic a doctor's join link points to
 *     tags: [Clinics]
 *     parameters:
 *       - { in: path, name: slug, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Clinic name and city }
 *       404: { description: No such clinic, or it is suspended }
 */
router.get("/join/:slug", getJoinableClinic);

/**
 * @swagger
 * tags:
 *   name: Clinics
 *   description: Public clinic directory
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     PublicClinic:
 *       type: object
 *       properties:
 *         id:              { type: integer }
 *         slug:            { type: string, example: amman-family-health }
 *         name:            { type: string }
 *         nameAr:          { type: string, nullable: true }
 *         description:     { type: string, nullable: true }
 *         descriptionAr:   { type: string, nullable: true }
 *         city:            { type: string, example: Amman, description: One of the Jordanian cities in src/lib/jordanCities.js }
 *         address:         { type: string, nullable: true }
 *         addressAr:       { type: string, nullable: true }
 *         phone:           { type: string, nullable: true }
 *         email:           { type: string, nullable: true }
 *         doctorCount:     { type: integer }
 *         specialisations: { type: array, items: { type: string } }
 *         averageRating:   { type: number }
 *         reviewCount:     { type: integer }
 */

/**
 * @swagger
 * /api/clinics:
 *   get:
 *     summary: List active clinics that have at least one approved doctor
 *     tags: [Clinics]
 *     responses:
 *       200:
 *         description: Clinics with doctor count, specialities and rating
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 clinics:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/PublicClinic' }
 */
router.get("/", getPublicClinics);

/**
 * @swagger
 * /api/clinics/{slug}:
 *   get:
 *     summary: Get one active clinic and its approved doctors
 *     tags: [Clinics]
 *     parameters:
 *       - in: path
 *         name: slug
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Clinic details and doctors (same shape as GET /api/doctors items)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 clinic:  { $ref: '#/components/schemas/PublicClinic' }
 *                 doctors: { type: array, items: { type: object } }
 *       404:
 *         description: Clinic not found or not active
 */
router.get("/:slug", getPublicClinic);

export default router;
