import { Router } from "express";
import { body }   from "express-validator";
import { authenticate, authorizeDoctor } from "../middlewares/auth.middleware.js";
import {
  getDoctorAppointments,
  updateAppointmentStatus,
  addAppointmentNotes,
  getPatientNotes,
  getClinicPatientNotes,
  completeAppointment,
  markNoShow,
} from "../controllers/doctor.appointment.controller.js";
import {
  searchClinicPatients,
  createClinicPatient,
  getWalkInSlots,
  createWalkInAppointment,
} from "../controllers/walkIn.controller.js";
import validate from "../middlewares/validate.middleware.js";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: Doctor Appointments
 *   description: Doctor appointment management endpoints
 */

/**
 * @swagger
 * /api/doctor/appointments:
 *   get:
 *     summary: Get all appointments for logged in doctor
 *     tags: [Doctor Appointments]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of doctor appointments
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 appointments:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: integer
 *                       patientName:
 *                         type: string
 *                       date:
 *                         type: string
 *                       time:
 *                         type: string
 *                       status:
 *                         type: string
 *                       reason:
 *                         type: string
 *       401:
 *         description: Unauthorized
 */
router.get("/appointments", authenticate, authorizeDoctor, getDoctorAppointments);

/**
 * @swagger
 * /api/doctor/appointments/{id}/status:
 *   patch:
 *     summary: Confirm or cancel an appointment
 *     tags: [Doctor Appointments]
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
 *             required: [status]
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [CONFIRMED, CANCELLED]
 *               rejectionReason:
 *                 type: string
 *                 example: Doctor unavailable
 *     responses:
 *       200:
 *         description: Appointment status updated
 *       404:
 *         description: Appointment not found
 *       401:
 *         description: Unauthorized
 */
router.patch(
  "/appointments/:id/status",
  authenticate,
  authorizeDoctor,
  [
    body("status").notEmpty().withMessage("Status is required")
      .isIn(["CONFIRMED", "CANCELLED"]).withMessage("Status must be CONFIRMED or CANCELLED"),
    body("rejectionReason").optional().isString(),
  ],
  validate,
  updateAppointmentStatus
);

/**
 * @swagger
 * /api/doctor/appointments/{id}/notes:
 *   patch:
 *     summary: Add notes to an appointment
 *     tags: [Doctor Appointments]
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
 *             required: [notes]
 *             properties:
 *               notes:
 *                 type: string
 *                 example: Patient needs follow-up in 2 weeks
 *     responses:
 *       200:
 *         description: Notes added successfully
 *       404:
 *         description: Appointment not found
 *       401:
 *         description: Unauthorized
 */
router.patch(
  "/appointments/:id/notes",
  authenticate,
  authorizeDoctor,
  [
    body("notes").notEmpty().withMessage("Notes cannot be empty"),
  ],
  validate,
  addAppointmentNotes
);

/**
 * @swagger
 * /api/doctor/patients/{patientId}/notes:
 *   get:
 *     summary: Get all notes for a patient
 *     tags: [Doctor Appointments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: patientId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Patient notes returned
 *       401:
 *         description: Unauthorized
 */
router.get("/patients/:patientId/notes", authenticate, authorizeDoctor, getPatientNotes);

/**
 * @swagger
 * /api/doctor/clinic-patients:
 *   get:
 *     summary: Search the clinic's walk-in patient files by phone or name
 *     tags: [Walk-in Patients]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: "{ patients: [{ id, name, firstName, lastName, phone, email, dateOfBirth, visits, lastVisitAt }] } (at most 20)"
 *   post:
 *     summary: Create a walk-in patient file (no platform account)
 *     tags: [Walk-in Patients]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [firstName, lastName, phone]
 *             properties:
 *               firstName: { type: string }
 *               lastName: { type: string }
 *               phone: { type: string }
 *               email: { type: string }
 *               dateOfBirth: { type: string, example: "1990-05-01" }
 *     responses:
 *       201:
 *         description: Patient file created
 *       409:
 *         description: "DUPLICATE_PATIENT: the clinic already has a file with this name and phone (returned as patient)"
 */
router.get("/clinic-patients", authenticate, authorizeDoctor, searchClinicPatients);
router.post("/clinic-patients", authenticate, authorizeDoctor, createClinicPatient);

/**
 * @swagger
 * /api/doctor/clinic-patients/{clinicPatientId}/notes:
 *   get:
 *     summary: Get all notes for a walk-in patient file
 *     tags: [Walk-in Patients]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: clinicPatientId
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Patient notes returned
 */
router.get("/clinic-patients/:clinicPatientId/notes", authenticate, authorizeDoctor, getClinicPatientNotes);

/**
 * @swagger
 * /api/doctor/walk-in/slots:
 *   get:
 *     summary: The doctor's free slots on a day (today's past slots left out)
 *     tags: [Walk-in Patients]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: date
 *         required: true
 *         schema:
 *           type: string
 *           example: "2027-01-02"
 *     responses:
 *       200:
 *         description: "{ date, appointmentDuration, slots: [\"09:00 AM\", ...] }"
 */
router.get("/walk-in/slots", authenticate, authorizeDoctor, getWalkInSlots);

/**
 * @swagger
 * /api/doctor/appointments:
 *   post:
 *     summary: Book a walk-in appointment in the doctor's own schedule (starts CONFIRMED)
 *     description: Give clinicPatientId for an existing file, or patient to create one with the booking. Same slot rules as online booking.
 *     tags: [Walk-in Patients]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [date, time]
 *             properties:
 *               date: { type: string, example: "2027-01-02" }
 *               time: { type: string, example: "10:30 AM" }
 *               reason: { type: string }
 *               clinicPatientId: { type: integer }
 *               patient:
 *                 type: object
 *                 properties:
 *                   firstName: { type: string }
 *                   lastName: { type: string }
 *                   phone: { type: string }
 *                   email: { type: string }
 *                   dateOfBirth: { type: string }
 *     responses:
 *       201:
 *         description: Walk-in appointment booked
 *       409:
 *         description: Slot already booked or blocked, or DUPLICATE_PATIENT
 */
router.post("/appointments", authenticate, authorizeDoctor, createWalkInAppointment);

/**
 * @swagger
 * /api/doctor/appointments/{id}/complete:
 *   patch:
 *     summary: Mark an appointment as complete (the patient attended and paid at the clinic)
 *     description: Records the face-to-face payment (consultation fee) unless the appointment was already paid online.
 *     tags: [Doctor Appointments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               paymentMethod:
 *                 type: string
 *                 enum: [CASH, CARD]
 *                 default: CASH
 *     responses:
 *       200:
 *         description: Appointment marked as complete
 *       404:
 *         description: Appointment not found
 *       401:
 *         description: Unauthorized
 */
router.patch("/appointments/:id/complete", authenticate, authorizeDoctor, completeAppointment);

/**
 * @swagger
 * /api/doctor/appointments/{id}/no-show:
 *   patch:
 *     summary: Mark a confirmed appointment as a no-show (the patient did not attend)
 *     description: Allowed on or after the appointment date. Stored with the MISSED status and counted in the patient's no-show record.
 *     tags: [Doctor Appointments]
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
 *         description: Appointment marked as no-show; returns the patient's updated noShowCount
 *       400:
 *         description: Not a confirmed appointment, or the appointment date is in the future
 *       404:
 *         description: Appointment not found
 *       401:
 *         description: Unauthorized
 */
router.patch("/appointments/:id/no-show", authenticate, authorizeDoctor, markNoShow);

export default router;