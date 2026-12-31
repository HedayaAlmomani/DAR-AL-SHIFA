import prisma from "../lib/prisma.js";
import { isClinicPayment, paymentMethod } from "../lib/noShows.js";
import { recordAudit } from "../lib/audit.js";
import { notify } from "../lib/notify.js";

// Online payment (POST /api/payments) has been removed: patients pay face-to-face at the
// clinic, and the payment is recorded when the doctor marks the visit as completed
// (PATCH /api/doctor/appointments/:id/complete). The endpoints below keep the payment
// history, invoices and refunds of earlier online payments available.

// GET /api/payments/appointment/:appointmentId
export const getPaymentByAppointment = async (req, res) => {
  const patientId     = req.user.id;
  const appointmentId = parseInt(req.params.appointmentId);

  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid appointment ID" });
  }

  try {
    const payment = await prisma.payment.findFirst({
      where: { appointmentId, patientId },
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment not found",
      });
    }

    return res.status(200).json({ success: true, payment });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/payments/my
export const getMyPayments = async (req, res) => {
  const patientId = req.user.id;

  try {
    const payments = await prisma.payment.findMany({
      where: { patientId },
      include: {
        appointment: {
          include: {
            doctor: {
              select: {
                firstName:      true,
                lastName:       true,
                specialisation: true,
              },
            },
          },
        },
      },
      orderBy: { paidAt: "desc" },
    });

    const formatted = payments.map((p) => ({
      id:             p.id,
      appointmentId:  p.appointmentId,
      doctorName:     `Dr. ${p.appointment.doctor.firstName} ${p.appointment.doctor.lastName}`,
      specialisation: p.appointment.doctor.specialisation,
      date:           p.appointment.date,
      time:           p.appointment.time,
      amount:         p.amount,
      serviceFee:     p.serviceFee,
      total:          p.total,
      cardLast4:      isClinicPayment(p) ? null : p.cardLast4,
      cardName:       isClinicPayment(p) ? null : p.cardName,
      method:         paymentMethod(p),
      status:         p.status,
      paidAt:         p.paidAt,
      refundedAt:     p.refundedAt,
    }));

    return res.status(200).json({ success: true, payments: formatted });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
// DELETE /api/payments/:id/refund
export const refundPayment = async (req, res) => {
  const patientId = req.user.id;
  const paymentId = parseInt(req.params.id);

  if (!Number.isInteger(paymentId) || paymentId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid payment ID" });
  }

  try {
    const payment = await prisma.payment.findFirst({
      where: { id: paymentId, patientId },
      include: { appointment: { select: { id: true, status: true, date: true, time: true, doctorId: true } } },
    });

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment not found",
      });
    }

    if (payment.status === "REFUNDED") {
      return res.status(400).json({
        success: false,
        message: "This payment has already been refunded",
      });
    }

    // Payments taken at the clinic are refunded at the clinic, not online.
    if (isClinicPayment(payment)) {
      return res.status(400).json({
        success: false,
        message: "This payment was made at the clinic. Please contact the clinic for a refund.",
      });
    }

    // A visit that has already happened cannot be self-refunded by the patient.
    if (["COMPLETED", "MISSED"].includes(payment.appointment.status)) {
      return res.status(400).json({
        success: false,
        message: "This appointment has already taken place and cannot be refunded online. Please contact support.",
      });
    }

    // Keep the payment record (mark it REFUNDED) so there is an audit trail,
    // and release the slot by cancelling the appointment.
    await prisma.$transaction([
      prisma.payment.update({
        where: { id: paymentId },
        data:  { status: "REFUNDED", refundedAt: new Date() },
      }),
      prisma.appointment.update({
        where: { id: payment.appointmentId },
        data:  { status: "CANCELLED" },
      }),
    ]);

    // Audit trail (the patient is the actor) + notifications for both sides.
    await recordAudit({
      actorType:  "PATIENT",
      actorId:    patientId,
      clinicId:   payment.clinicId,
      action:     "PAYMENT_REFUNDED",
      targetType: "Payment",
      targetId:   paymentId,
      details:    `Refunded Rs.${payment.total} for appointment #${payment.appointmentId}`,
    });
    await notify({
      userType: "PATIENT",
      userId:   patientId,
      clinicId: payment.clinicId,
      type:     "PAYMENT_REFUNDED",
      title:    "Refund processed",
      message:  `Your payment of Rs.${payment.total} was refunded and the appointment was cancelled.`,
      link:     "/billing",
    });
    await notify({
      userType: "DOCTOR",
      userId:   payment.appointment.doctorId,
      clinicId: payment.clinicId,
      type:     "APPOINTMENT_CANCELLED",
      title:    "Appointment cancelled",
      message:  `A paid appointment was cancelled after the patient requested a refund.`,
      link:     "/doctor/appointments",
    });

    return res.status(200).json({
      success: true,
      message: "Payment refunded and appointment cancelled successfully",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};