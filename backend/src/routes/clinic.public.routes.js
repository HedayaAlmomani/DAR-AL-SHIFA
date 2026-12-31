import express from "express";
import { getPublicClinic, getPublicClinics } from "../controllers/clinic.controller.js";

const router = express.Router();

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
 *         city:            { type: string, nullable: true }
 *         cityAr:          { type: string, nullable: true }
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
