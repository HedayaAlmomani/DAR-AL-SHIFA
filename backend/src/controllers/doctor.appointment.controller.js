import prisma from "../lib/prisma.js";
import { notify } from "../lib/notify.js";
import { recordAudit } from "../lib/audit.js";
import {
  NO_SHOW_STATUS,
  CLINIC_PAYMENT,
  CLINIC_PAYMENT_METHODS,
  getNoShowStats,
  getNoShowStatsForAppointments,
  noShowFields,
  isTodayOrPast,
  paymentMethod,
} from "../lib/noShows.js";
import { includePeople, patientFields, patientKeyOf } from "../lib/patientRef.js";

const fmtDate = (d) => new Date(d).toISOString().slice(0, 10);

// GET /api/doctor/appointments
export const getDoctorAppointments = async (req, res) => {
  try {
    const appointments = await prisma.appointment.findMany({
      where: { doctorId: req.user.id },
      include: {
        ...includePeople(),
        payment: { select: { amount: true, total: true, cardName: true, cardLast4: true, status: true, paidAt: true } },
      },
      orderBy: { date: "asc" },
    });

    // No-show history per patient within this doctor's clinic, so repeat no-shows can be flagged.
    const noShows = await getNoShowStatsForAppointments(appointments, req.user.clinicId);

    const formatted = appointments.map((appt) => ({
      id:              appt.id,
      ...patientFields(appt),
      date:            appt.date,
      time:            appt.time,
      reason:          appt.reason,
      notes:           appt.notes || null,
      status:          appt.status,
      rejectionReason: appt.rejectionReason,
      payment:         appt.payment && appt.payment.status === "SUCCESS"
        ? { amount: appt.payment.amount, method: paymentMethod(appt.payment), paidAt: appt.payment.paidAt }
        : null,
      ...noShowFields(noShows, patientKeyOf(appt)),
    }));

    return res.status(200).json({ success: true, appointments: formatted });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PATCH /api/doctor/appointments/:id/status
export const updateAppointmentStatus = async (req, res) => {
  const { id }                      = req.params;
  const { status, rejectionReason } = req.body;

  const parsedId = Number(id);
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment ID",
    });
  }

  if (!["CONFIRMED", "CANCELLED"].includes(status)) {
    return res.status(400).json({
      success: false,
      message: "Status must be CONFIRMED or CANCELLED",
    });
  }

  if (status === "CANCELLED" && !rejectionReason?.trim()) {
    return res.status(400).json({
      success: false,
      message: "Rejection reason is required when cancelling",
    });
  }

  try {
    const appointment = await prisma.appointment.findFirst({
      where: { id: parsedId, doctorId: req.user.id },
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    if (appointment.status !== "PENDING") {
      return res.status(400).json({
        success: false,
        message: "Only pending appointments can be updated",
      });
    }

    const updated = await prisma.appointment.update({
      where: { id: parsedId },
      data: {
        status,
        rejectionReason: status === "CANCELLED" ? rejectionReason : null,
      },
    });

    // Notify the patient of the outcome.
    await notify({
      userType: "PATIENT",
      userId:   appointment.patientId,
      clinicId: appointment.clinicId,
      type:     status === "CONFIRMED" ? "APPOINTMENT_CONFIRMED" : "APPOINTMENT_CANCELLED",
      title:    status === "CONFIRMED" ? "Appointment confirmed" : "Appointment declined",
      message:  status === "CONFIRMED"
        ? `Your appointment on ${fmtDate(updated.date)} at ${updated.time} has been confirmed. Please pay the consultation fee at the clinic (cash or card) when you visit.`
        : `Your appointment on ${fmtDate(updated.date)} at ${updated.time} was declined${rejectionReason ? `: ${rejectionReason.trim()}` : "."}`,
      link:     "/my-appointments",
    });

    return res.status(200).json({
      success:     true,
      message:     `Appointment ${status === "CONFIRMED" ? "confirmed" : "rejected"} successfully`,
      appointment: updated,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PATCH /api/doctor/appointments/:id/notes
export const addAppointmentNotes = async (req, res) => {
  const { id }    = req.params;
  const { notes } = req.body;
  const doctorId  = req.user.id;

  const parsedId = Number(id);
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment ID",
    });
  }

  if (!notes?.trim()) {
    return res.status(400).json({
      success: false,
      message: "Notes cannot be empty",
    });
  }

  try {
    const appointment = await prisma.appointment.findFirst({
      where: { id: parsedId, doctorId },
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    const updated = await prisma.appointment.update({
      where: { id: parsedId },
      data:  { notes: notes.trim() },
    });

    return res.status(200).json({
      success:     true,
      message:     "Notes saved successfully",
      appointment: updated,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/doctor/patients/:patientId/notes
export const getPatientNotes = async (req, res) => {
  const doctorId  = req.user.id;
  const patientId = Number(req.params.patientId);

  if (!Number.isInteger(patientId) || patientId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid patient ID" });
  }

  try {
    const appointments = await prisma.appointment.findMany({
      where: {
        doctorId,
        patientId,
        notes: { not: null },
      },
      orderBy: { date: "desc" },
      select: {
        id:     true,
        date:   true,
        time:   true,
        reason: true,
        notes:  true,
      },
    });

    const notes = appointments.map((apt) => ({
      id:      apt.id,
      date:    new Date(apt.date).toLocaleDateString("en-US", {
        month: "short", day: "numeric", year: "numeric"
      }),
      time:    apt.time,
      reason:  apt.reason || "—",
      summary: apt.notes,
    }));

    const noShows = await getNoShowStats([patientId], req.user.clinicId);

    return res.status(200).json({ success: true, notes, ...noShowFields(noShows, patientId) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
// GET /api/doctor/clinic-patients/:clinicPatientId/notes
// The same as getPatientNotes, for a clinic patient file (a walk-in without an account).
export const getClinicPatientNotes = async (req, res) => {
  const doctorId        = req.user.id;
  const clinicPatientId = Number(req.params.clinicPatientId);

  if (!Number.isInteger(clinicPatientId) || clinicPatientId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid patient ID" });
  }

  try {
    const appointments = await prisma.appointment.findMany({
      where:   { doctorId, clinicPatientId, notes: { not: null } },
      orderBy: { date: "desc" },
      select:  { id: true, date: true, time: true, reason: true, notes: true },
    });

    const notes = appointments.map((apt) => ({
      id:      apt.id,
      date:    new Date(apt.date).toLocaleDateString("en-US", {
        month: "short", day: "numeric", year: "numeric"
      }),
      time:    apt.time,
      reason:  apt.reason || "—",
      summary: apt.notes,
    }));

    const noShows = await getNoShowStatsForAppointments([{ clinicPatientId }], req.user.clinicId);

    return res.status(200).json({ success: true, notes, ...noShowFields(noShows, `C${clinicPatientId}`) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PATCH /api/doctor/appointments/:id/complete
// The patient attended and paid at the clinic. Body (optional): { paymentMethod: "CASH" | "CARD" }.
// The face-to-face payment is recorded in the Payment table so billing, invoices and earnings stay complete.
export const completeAppointment = async (req, res) => {
  const doctorId = req.user.id;
  const { id }   = req.params;
  const method   = String(req.body?.paymentMethod || "CASH").toUpperCase();

  if (!CLINIC_PAYMENT_METHODS.includes(method)) {
    return res.status(400).json({
      success: false,
      message: "Payment method must be CASH or CARD",
    });
  }

  const parsedId = Number(id);
  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment ID",
    });
  }

  try {
    const appointment = await prisma.appointment.findFirst({
      where: { id: parsedId, doctorId },
      include: { payment: true, doctor: { select: { consultationFee: true } } },
    });

    if (!appointment) {
      return res.status(404).json({
        success: false,
        message: "Appointment not found",
      });
    }

    if (!["CONFIRMED", "PAID"].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        message: "Only confirmed or paid appointments can be marked as completed",
      });
    }

    // Appointments paid through the old online checkout already have a payment.
    const fee = Number(appointment.doctor?.consultationFee) || 0;
    const recordPayment = !appointment.payment;

    const [updated] = await prisma.$transaction([
      prisma.appointment.update({
        where: { id: parsedId },
        data:  { status: "COMPLETED" },
      }),
      ...(recordPayment
        ? [prisma.payment.create({
            data: {
              clinicId:      appointment.clinicId,
              appointmentId:   parsedId,
              patientId:       appointment.patientId,
              clinicPatientId: appointment.clinicPatientId,
              amount:        fee,
              serviceFee:    0,
              total:         fee,
              cardName:      CLINIC_PAYMENT,
              cardLast4:     method,
              status:        "SUCCESS",
            },
          })]
        : []),
    ]);

    await notify({
      userType: "PATIENT",
      userId:   appointment.patientId,
      clinicId: appointment.clinicId,
      type:     "APPOINTMENT_COMPLETED",
      title:    "Appointment completed",
      message:  `Your appointment on ${fmtDate(updated.date)} is complete. You can now leave a review.`,
      link:     "/my-appointments",
    });

    await recordAudit({
      actorType:  "DOCTOR",
      actorId:    doctorId,
      action:     "APPOINTMENT_COMPLETED",
      targetType: "APPOINTMENT",
      targetId:   parsedId,
      details:    recordPayment ? `Paid at clinic (${method}): ${fee}` : "Completed (paid online earlier)",
      clinicId:   appointment.clinicId,
    });

    return res.status(200).json({
      success:     true,
      message:     "Appointment marked as completed",
      appointment: updated,
      payment:     recordPayment ? { amount: fee, method } : { amount: appointment.payment.amount, method: paymentMethod(appointment.payment) },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PATCH /api/doctor/appointments/:id/no-show
// The patient did not come to a confirmed appointment. Only possible on or after the appointment day.
export const markNoShow = async (req, res) => {
  const doctorId = req.user.id;
  const parsedId = Number(req.params.id);

  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid appointment ID" });
  }

  try {
    const appointment = await prisma.appointment.findFirst({
      where: { id: parsedId, doctorId },
    });

    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (!["CONFIRMED", "PAID"].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        message: "Only confirmed appointments can be marked as a no-show",
      });
    }

    if (!isTodayOrPast(appointment.date)) {
      return res.status(400).json({
        success: false,
        message: "An appointment can only be marked as a no-show on or after its date",
      });
    }

    const updated = await prisma.appointment.update({
      where: { id: parsedId },
      data:  { status: NO_SHOW_STATUS },
    });

    const stats = await getNoShowStatsForAppointments([appointment], appointment.clinicId);

    await recordAudit({
      actorType:  "DOCTOR",
      actorId:    doctorId,
      action:     "APPOINTMENT_NO_SHOW",
      targetType: "APPOINTMENT",
      targetId:   parsedId,
      details:    appointment.patientId
        ? `Patient ${appointment.patientId} did not attend`
        : `Clinic patient file ${appointment.clinicPatientId} did not attend`,
      clinicId:   appointment.clinicId,
    });

    await notify({
      userType: "PATIENT",
      userId:   appointment.patientId,
      clinicId: appointment.clinicId,
      type:     "APPOINTMENT_NO_SHOW",
      title:    "Missed appointment",
      message:  `You were marked as absent (no-show) for your appointment on ${fmtDate(updated.date)} at ${updated.time}. Please cancel in advance if you cannot attend.`,
      link:     "/my-appointments",
    });

    return res.status(200).json({
      success:     true,
      message:     "Appointment marked as no-show",
      appointment: updated,
      ...noShowFields(stats, patientKeyOf(appointment)),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};