import prisma from "../lib/prisma.js";
import { NO_SHOW_STATUS, paymentMethod } from "../lib/noShows.js";
import { blockedSlotLabels } from "../lib/slots.js";
import { notify } from "../lib/notify.js";
import { bookAppointment, clinicTakesBookings, CLINIC_CLOSED, validateSlot } from "../lib/booking.js";

const fmtDate = (d) => new Date(d).toISOString().slice(0, 10);

// POST /api/appointments
// The patient books online; the rules (doctor, clinic, slot) live in lib/booking.js.
export const createAppointment = async (req, res) => {
  const { doctorId, date, time, reason } = req.body;

  try {
    const result = await bookAppointment({
      doctorId,
      date,
      time,
      reason,
      patientId: req.user.id,
      status:    "PENDING",
      source:    "ONLINE",
      include: {
        doctor: {
          select: {
            firstName:      true,
            lastName:       true,
            specialisation: true,
            profilePhoto:   true,
          },
        },
      },
    });
    if (!result.ok) return res.status(result.status).json(result.body);
    const { appointment } = result;

    // Let the doctor know a new appointment is awaiting their confirmation.
    await notify({
      userType: "DOCTOR",
      userId:   appointment.doctorId,
      clinicId: appointment.clinicId,
      type:     "NEW_APPOINTMENT",
      title:    "New appointment request",
      message:  `A patient booked ${fmtDate(appointment.date)} at ${appointment.time}.`,
      link:     "/doctor/appointments",
    });

    return res.status(201).json({
      success:     true,
      message:     "Appointment booked successfully",
      appointment,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/appointments/my
export const getMyAppointments = async (req, res) => {
  try {
    const appointments = await prisma.appointment.findMany({
      where: { patientId: req.user.id },
      include: {
        doctor: {
          select: {
            firstName:       true,
            lastName:        true,
            specialisation:  true,
            profilePhoto:    true,
            consultationFee: true,
          },
        },
        payment: { select: { amount: true, total: true, cardName: true, cardLast4: true, status: true, paidAt: true } },
      },
      orderBy: { date: "desc" },
    });

    const formatted = appointments.map((appt) => ({
      id:              appt.id,
      doctorId:        appt.doctorId,
      doctorName:      `Dr. ${appt.doctor.firstName} ${appt.doctor.lastName}`,
      specialisation:  appt.doctor.specialisation,
      profilePhoto:    appt.doctor.profilePhoto,
      consultationFee: appt.doctor.consultationFee || 0,
      date:            appt.date,
      time:            appt.time,
      reason:          appt.reason,
      status:          appt.status.charAt(0) + appt.status.slice(1).toLowerCase(),
      rejectionReason: appt.rejectionReason,
      noShow:          appt.status === NO_SHOW_STATUS,
      payment:         appt.payment
        ? {
            amount: appt.payment.total || appt.payment.amount,
            method: paymentMethod(appt.payment),
            status: appt.payment.status,
            paidAt: appt.payment.paidAt,
          }
        : null,
    }));

    return res.status(200).json({ success: true, appointments: formatted });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/appointments/booked-slots/:doctorId/:date
export const getBookedSlots = async (req, res) => {
  const { doctorId, date } = req.params;

  const doctorIdNum = Number(doctorId);
  if (!Number.isInteger(doctorIdNum)) {
    return res.status(400).json({ success: false, message: "Invalid doctorId" });
  }

  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(date)) {
    return res.status(400).json({
      success: false,
      message: "Invalid date format, expected YYYY-MM-DD",
    });
  }

  try {
    const startOfDay = new Date(`${date}T00:00:00.000Z`);
    const endOfDay   = new Date(`${date}T23:59:59.999Z`);

    if (isNaN(startOfDay.getTime()) || isNaN(endOfDay.getTime())) {
      return res.status(400).json({ success: false, message: "Invalid date value" });
    }

    // Get booked appointments
    const appointments = await prisma.appointment.findMany({
      where: {
        doctorId: doctorIdNum,
        date:     { gte: startOfDay, lte: endOfDay },
        status:   { notIn: ["CANCELLED"] },
      },
      select: { time: true },
    });

    const [blocked, doctor] = await Promise.all([
      prisma.blockedSlot.findMany({
        where: {
          doctorId: doctorIdNum,
          date:     { gte: startOfDay, lte: endOfDay },
        },
        select: { startTime: true, endTime: true },
      }),
      prisma.doctor.findUnique({
        where: { id: doctorIdNum },
        select: { appointmentDuration: true },
      }),
    ]);

    // Expand each block into the slot labels it covers at the doctor's
    // appointment duration, so sub-hour slots inside a block are greyed out too.
    const duration = doctor?.appointmentDuration || 30;
    const blockedTimes = blockedSlotLabels(blocked, duration);

    const bookedSlots = [
      ...appointments.map((a) => a.time),
      ...blockedTimes,
    ];

    return res.status(200).json({ success: true, bookedSlots });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PATCH /api/appointments/:id/reschedule
export const rescheduleAppointment = async (req, res) => {
  const { id }         = req.params;
  const { date, time } = req.body;

  const appointmentId = Number(id);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid appointment ID" });
  }

  if (!date || !time) {
    return res.status(400).json({ success: false, message: "Date and time are required" });
  }

  try {
    const appointment = await prisma.appointment.findFirst({
      where: { id: appointmentId, patientId: req.user.id },
    });

    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (!["PENDING", "CONFIRMED"].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        message: "Only pending or confirmed appointments can be rescheduled",
      });
    }

    const now = new Date();
    if (new Date(appointment.date) <= now) {
      return res.status(400).json({
        success: false,
        message: "Only future appointments can be rescheduled",
      });
    }

    const dateStr    = date.split("T")[0];
    const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
    const endOfDay   = new Date(`${dateStr}T23:59:59.999Z`);

    if (startOfDay <= now) {
      return res.status(400).json({
        success: false,
        message: "Reschedule date must be in the future",
      });
    }

    // Validate the new slot against the doctor's real availability / blocks.
    // Moving a visit to a new time counts as a booking; cancelling stays possible.
    if (!(await clinicTakesBookings(appointment.clinicId))) {
      return res.status(400).json(CLINIC_CLOSED);
    }

    const doctor = await prisma.doctor.findUnique({
      where: { id: appointment.doctorId },
      select: { appointmentDuration: true },
    });
    const slotError = await validateSlot(appointment.doctorId, doctor, date, time);
    if (slotError) {
      return res.status(slotError.status).json({ success: false, message: slotError.message });
    }

    const conflict = await prisma.appointment.findFirst({
      where: {
        doctorId: appointment.doctorId,
        date:     { gte: startOfDay, lte: endOfDay },
        time,
        status:   { notIn: ["CANCELLED"] },
        NOT:      { id: appointmentId },
      },
    });

    if (conflict) {
      return res.status(409).json({
        success: false,
        message: "This time slot is already booked",
      });
    }

    let updated;
    try {
      updated = await prisma.appointment.update({
        where: { id: appointmentId },
        data: {
          date:            startOfDay,
          time,
          status:          "PENDING",
          rejectionReason: null,
          reminderSent:    false, // re-arm the reminder for the new date/time
        },
      });
    } catch (err) {
      if (err.code === "P2002") {
        return res.status(409).json({
          success: false,
          message: "This time slot is already booked",
        });
      }
      throw err;
    }

    // Notify both parties so neither relies on having initiated the change:
    // the doctor re-confirms the new slot, the patient has a record of it.
    await notify({
      userType: "DOCTOR",
      userId:   appointment.doctorId,
      clinicId: appointment.clinicId,
      type:     "APPOINTMENT_RESCHEDULED",
      title:    "Appointment rescheduled",
      message:  `A patient rescheduled to ${fmtDate(updated.date)} at ${updated.time}.`,
      link:     "/doctor/appointments",
    });
    await notify({
      userType: "PATIENT",
      userId:   appointment.patientId,
      clinicId: appointment.clinicId,
      type:     "APPOINTMENT_RESCHEDULED",
      title:    "Appointment rescheduled",
      message:  `Your appointment was rescheduled to ${fmtDate(updated.date)} at ${updated.time}. Awaiting doctor confirmation.`,
      link:     "/patient/appointments",
    });

    return res.status(200).json({
      success:     true,
      message:     "Appointment rescheduled successfully. Awaiting doctor confirmation.",
      appointment: updated,
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PATCH /api/appointments/:id/cancel
export const cancelAppointment = async (req, res) => {
  const { id } = req.params;

  const appointmentId = Number(id);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid appointment ID" });
  }

  try {
    const appointment = await prisma.appointment.findFirst({
      where: { id: appointmentId, patientId: req.user.id },
    });

    if (!appointment) {
      return res.status(404).json({ success: false, message: "Appointment not found" });
    }

    if (!["PENDING", "CONFIRMED"].includes(appointment.status)) {
      return res.status(400).json({
        success: false,
        message: "Only pending or confirmed appointments can be cancelled",
      });
    }

    const updated = await prisma.appointment.update({
      where: { id: appointmentId },
      data:  { status: "CANCELLED" },
    });

    // Notify the doctor that the patient cancelled.
    await notify({
      userType: "DOCTOR",
      userId:   appointment.doctorId,
      clinicId: appointment.clinicId,
      type:     "APPOINTMENT_CANCELLED",
      title:    "Appointment cancelled",
      message:  `A patient cancelled their appointment on ${fmtDate(updated.date)} at ${updated.time}.`,
      link:     "/doctor/appointments",
    });

    return res.status(200).json({
      success:     true,
      message:     "Appointment cancelled successfully",
      appointment: updated,
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
// GET /api/appointments/outstanding
// Payment is made face-to-face at the clinic. This lists upcoming confirmed visits that
// have not been paid yet, with the consultation fee due at the clinic.
export const getOutstandingBalance = async (req, res) => {
  const patientId = req.user.id;

  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const unpaidAppointments = await prisma.appointment.findMany({
      where: {
        patientId,
        status:  "CONFIRMED",
        payment: null,
      },
      include: {
        doctor: {
          select: {
            firstName:       true,
            lastName:        true,
            specialisation:  true,
            consultationFee: true,
          },
        },
      },
      orderBy: { date: "asc" },
    });

    const formatted = unpaidAppointments.map((appt) => ({
      id:              appt.id,
      doctorName:      `Dr. ${appt.doctor.firstName} ${appt.doctor.lastName}`,
      specialisation:  appt.doctor.specialisation,
      consultationFee: appt.doctor.consultationFee || 0,
      totalAmount:     appt.doctor.consultationFee || 0,
      date:            appt.date,
      time:            appt.time,
      status:          appt.status,
      payAtClinic:     true,
      daysUntilVisit:  Math.max(0, Math.ceil((new Date(appt.date) - today) / (1000 * 60 * 60 * 24))),
    }));

    const totalOutstanding = formatted.reduce((sum, appt) => sum + appt.totalAmount, 0);

    return res.status(200).json({
      success:      true,
      payAtClinic:  true,
      totalOutstanding,
      unpaidAppointments: formatted,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
