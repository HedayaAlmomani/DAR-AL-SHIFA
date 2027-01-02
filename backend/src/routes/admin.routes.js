import { Router } from "express";
import { body }   from "express-validator";
import {
  adminLogin,
  getDoctors,
  getDoctorCounts,
  updateDoctorStatus,
  getDoctorProfiles,
  updateDoctorProfileStatus,
  getPatients,
  getNoShows,
  togglePatientStatus,
  deletePatient,
  getAdminLogs,
  getAuditLogs,
  toggleDoctorStatus,
  deleteDoctor,
} from "../controllers/admin.controller.js";
import {
  getAdminSpecialties,
  createSpecialty,
  updateSpecialty,
  deleteSpecialty,
} from "../controllers/specialty.controller.js";
import {
  searchClinicPatients,
  createClinicPatient,
  getWalkInSlots,
  createWalkInAppointment,
  getClinicAppointments,
} from "../controllers/walkIn.controller.js";
import { authenticate, authorizeAdmin, authorizeSuperAdmin } from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validate.middleware.js";
import { authLimiter } from "../middlewares/rateLimit.middleware.js";
import { changeAdminPassword } from "../controllers/password.controller.js";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Admin
 *   description: Admin management endpoints
 */

/**
 * @swagger
 * /api/admin/login:
 *   post:
 *     summary: Admin login
 *     tags: [Admin]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email:
 *                 type: string
 *                 example: admin@dams.com
 *               password:
 *                 type: string
 *                 example: Admin@1234
 *     responses:
 *       200:
 *         description: Login successful
 *       401:
 *         description: Invalid credentials
 */
router.post(
  "/login",
  [
    body("email").isEmail().withMessage("Valid email required"),
    body("password").notEmpty().withMessage("Password required"),
  ],
  authLimiter,
  validate,
  adminLogin
);

/**
 * @swagger
 * /api/admin/password:
 *   put:
 *     summary: Change the logged-in admin's password
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Password changed
 *       400:
 *         description: Current password incorrect or new password too short
 */
router.put("/password", authenticate, authorizeAdmin, changeAdminPassword);

/**
 * @swagger
 * /api/admin/doctors/counts:
 *   get:
 *     summary: Get doctor counts by status
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Doctor counts returned
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 counts:
 *                   type: object
 *                   properties:
 *                     pending:
 *                       type: integer
 *                     approved:
 *                       type: integer
 *                     rejected:
 *                       type: integer
 *                     pendingProfiles:
 *                       type: integer
 *       401:
 *         description: Unauthorized
 */
router.get("/doctors/counts", authenticate, authorizeAdmin, getDoctorCounts);

/**
 * @swagger
 * /api/admin/doctors:
 *   get:
 *     summary: Get all doctors by status
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [PENDING, APPROVED, REJECTED, SUSPENDED]
 *         description: Filter doctors by status
 *     responses:
 *       200:
 *         description: List of doctors
 *       401:
 *         description: Unauthorized
 */
router.get("/doctors", authenticate, authorizeAdmin, getDoctors);

/**
 * @swagger
 * /api/admin/doctors/{id}/status:
 *   patch:
 *     summary: Approve or reject a doctor account
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [APPROVED, REJECTED]
 *     responses:
 *       200:
 *         description: Doctor status updated
 *       404:
 *         description: Doctor not found
 */
router.patch("/doctors/:id/status", authenticate, authorizeAdmin, updateDoctorStatus);

/**
 * @swagger
 * /api/admin/profiles:
 *   get:
 *     summary: Get doctor profiles by profile status
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: profileStatus
 *         schema:
 *           type: string
 *           enum: [PENDING_REVIEW, APPROVED, REJECTED]
 *     responses:
 *       200:
 *         description: List of doctor profiles
 *       401:
 *         description: Unauthorized
 */
router.get("/profiles", authenticate, authorizeAdmin, getDoctorProfiles);

/**
 * @swagger
 * /api/admin/doctors/{id}/profileStatus:
 *   patch:
 *     summary: Approve or reject a doctor profile
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               profileStatus:
 *                 type: string
 *                 enum: [APPROVED, REJECTED]
 *     responses:
 *       200:
 *         description: Profile status updated
 *       404:
 *         description: Doctor not found
 */
router.patch("/doctors/:id/profileStatus", authenticate, authorizeAdmin, updateDoctorProfileStatus);

/**
 * @swagger
 * /api/admin/patients/logs:
 *   get:
 *     summary: Get admin activity logs
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of admin logs
 *       401:
 *         description: Unauthorized
 */
router.get("/patients/logs", authenticate, authorizeAdmin, getAdminLogs);
router.get("/audit-logs", authenticate, authorizeAdmin, getAuditLogs);

/**
 * @swagger
 * /api/admin/patients:
 *   get:
 *     summary: Get all patients
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search by name or email
 *     responses:
 *       200:
 *         description: List of patients, each with noShowCount, lastNoShowAt and repeatNoShow (scoped to the admin's clinic)
 *       401:
 *         description: Unauthorized
 */
router.get("/patients", authenticate, authorizeAdmin, getPatients);

/**
 * @swagger
 * /api/admin/no-shows:
 *   get:
 *     summary: No-show records and repeat no-show patients
 *     description: Appointments doctors marked as no-show (MISSED), newest first, with a per-patient summary. Tenant admins see their clinic only.
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: "{ summary, threshold, patients: [{ patientId, name, noShowCount, lastNoShowAt, repeatNoShow }], records: [...] }"
 *       401:
 *         description: Unauthorized
 */
router.get("/no-shows", authenticate, authorizeAdmin, getNoShows);

/**
 * @swagger
 * /api/admin/appointments:
 *   get:
 *     summary: The clinic's appointments (online and walk-in) for a date range
 *     description: Defaults to today. At most 62 days. Tenant admins see their clinic only; super-admins may pass clinicId.
 *     tags: [Walk-in Patients]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: query, name: from, schema: { type: string, example: "2027-01-02" } }
 *       - { in: query, name: to, schema: { type: string, example: "2027-01-08" } }
 *       - { in: query, name: doctorId, schema: { type: integer } }
 *       - { in: query, name: status, schema: { type: string } }
 *     responses:
 *       200:
 *         description: "{ from, to, appointments: [{ id, date, time, status, source, walkIn, patientName, patientPhone, doctorId, doctorName, ... }] }"
 *   post:
 *     summary: Book a walk-in appointment with one of the clinic's doctors (clinic admins only; starts CONFIRMED)
 *     description: Same body as POST /api/doctor/appointments, plus doctorId. The doctor is notified.
 *     tags: [Walk-in Patients]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Walk-in appointment booked
 *       403:
 *         description: Platform admins cannot book for a clinic
 */
router.get("/appointments", authenticate, authorizeAdmin, getClinicAppointments);
router.post("/appointments", authenticate, authorizeAdmin, createWalkInAppointment);

/**
 * @swagger
 * /api/admin/clinic-patients:
 *   get:
 *     summary: Search the clinic's walk-in patient files (clinic admins only)
 *     tags: [Walk-in Patients]
 *     security:
 *       - bearerAuth: []
 *   post:
 *     summary: Create a walk-in patient file (clinic admins only)
 *     tags: [Walk-in Patients]
 *     security:
 *       - bearerAuth: []
 */
router.get("/clinic-patients", authenticate, authorizeAdmin, searchClinicPatients);
router.post("/clinic-patients", authenticate, authorizeAdmin, createClinicPatient);

/**
 * @swagger
 * /api/admin/walk-in/slots:
 *   get:
 *     summary: A clinic doctor's free slots on a day (clinic admins only)
 *     tags: [Walk-in Patients]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - { in: query, name: doctorId, required: true, schema: { type: integer } }
 *       - { in: query, name: date, required: true, schema: { type: string } }
 */
router.get("/walk-in/slots", authenticate, authorizeAdmin, getWalkInSlots);

/**
 * @swagger
 * /api/admin/patients/{id}/suspend:
 *   patch:
 *     summary: Suspend or activate a patient account
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Patient status toggled
 *       404:
 *         description: Patient not found
 */
router.patch("/patients/:id/suspend", authenticate, authorizeSuperAdmin, togglePatientStatus);

/**
 * @swagger
 * /api/admin/patients/{id}:
 *   delete:
 *     summary: Permanently delete a patient account (super-admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Patient deleted successfully
 *       403:
 *         description: Forbidden - super-admin required
 *       404:
 *         description: Patient not found
 */
router.delete("/patients/:id", authenticate, authorizeSuperAdmin, deletePatient);

/**
 * @swagger
 * /api/admin/doctors/{id}/suspend:
 *   patch:
 *     summary: Suspend or activate a doctor account
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Doctor status toggled
 *       404:
 *         description: Doctor not found
 */
router.patch("/doctors/:id/suspend", authenticate, authorizeAdmin, toggleDoctorStatus);

/**
 * @swagger
 * /api/admin/doctors/{id}:
 *   delete:
 *     summary: Permanently delete a doctor account
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Doctor deleted successfully
 *       404:
 *         description: Doctor not found
 */
router.delete("/doctors/:id", authenticate, authorizeAdmin, deleteDoctor);

/**
 * @swagger
 * /api/admin/specialties:
 *   get:
 *     summary: List specialities with how many doctor accounts use each (a clinic admin counts only their clinic)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Specialities sorted by English name, each with doctorCount
 *   post:
 *     summary: Add a speciality (super-admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name]
 *             properties:
 *               name:   { type: string, example: Endocrinology, description: "English name, 2-60 characters, unique ignoring case" }
 *               nameAr: { type: string, nullable: true, example: الغدد الصماء }
 *     responses:
 *       201:
 *         description: Speciality added
 *       400:
 *         description: Invalid name
 *       403:
 *         description: Forbidden - super-admin required
 *       409:
 *         description: A speciality with this name already exists
 */
router.get("/specialties", authenticate, authorizeAdmin, getAdminSpecialties);
router.post("/specialties", authenticate, authorizeSuperAdmin, createSpecialty);

/**
 * @swagger
 * /api/admin/specialties/{id}:
 *   patch:
 *     summary: Rename a speciality or change its Arabic name (super-admin only). A new name also applies to its doctors.
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:   { type: string }
 *               nameAr: { type: string, nullable: true }
 *     responses:
 *       200:
 *         description: Speciality updated; doctorsUpdated says how many doctors got the new name
 *       400:
 *         description: Invalid name or nothing to update
 *       403:
 *         description: Forbidden - super-admin required
 *       404:
 *         description: Speciality not found
 *       409:
 *         description: Another speciality already has this name
 *   delete:
 *     summary: Delete a speciality no doctor uses (super-admin only)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Speciality deleted
 *       403:
 *         description: Forbidden - super-admin required
 *       404:
 *         description: Speciality not found
 *       409:
 *         description: Still used by doctors (doctorCount says how many)
 */
router.patch("/specialties/:id", authenticate, authorizeSuperAdmin, updateSpecialty);
router.delete("/specialties/:id", authenticate, authorizeSuperAdmin, deleteSpecialty);

export default router;