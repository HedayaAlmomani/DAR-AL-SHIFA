import express from "express";
import { getSpecialties } from "../controllers/specialty.controller.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Specialties
 *   description: Medical specialities doctors choose from (managed by platform admins)
 */

/**
 * @swagger
 * components:
 *   schemas:
 *     Specialty:
 *       type: object
 *       properties:
 *         id:          { type: integer }
 *         name:        { type: string, example: Cardiology, description: English name; what doctors store and ?specialisation= filters on }
 *         nameAr:      { type: string, nullable: true, example: أمراض القلب }
 *         doctorCount: { type: integer, description: Approved, listed doctors with this speciality }
 */

/**
 * @swagger
 * /api/specialties:
 *   get:
 *     summary: List every speciality (no login needed)
 *     tags: [Specialties]
 *     responses:
 *       200:
 *         description: Specialities sorted by English name
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:     { type: boolean }
 *                 specialties: { type: array, items: { $ref: '#/components/schemas/Specialty' } }
 */
router.get("/", getSpecialties);

export default router;
