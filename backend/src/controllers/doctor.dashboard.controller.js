import prisma from "../lib/prisma.js";
import { getNoShowStatsForAppointments, noShowFields } from "../lib/noShows.js";
import { includePeople, patientFields, patientKeyOf } from "../lib/patientRef.js";

// GET /api/doctor/dashboard
export const getDashboardStats = async (req, res) => {
  const doctorId = req.user.id;

  try {
    const todayStr   = new Date().toISOString().split("T")[0];
    const startOfDay = new Date(`${todayStr}T00:00:00.000Z`);
    const endOfDay   = new Date(`${todayStr}T23:59:59.999Z`);

    const todayCount = await prisma.appointment.count({
      where: {
        doctorId,
        date:   { gte: startOfDay, lte: endOfDay },
        status: { not: "CANCELLED" },
      },
    });

    const totalPatients = await prisma.appointment.count({
      where: { doctorId, status: "COMPLETED" },
    });

    const pendingCount = await prisma.appointment.count({
      where: { doctorId, status: "PENDING" },
    });

    const todayAppointments = await prisma.appointment.findMany({
      where: {
        doctorId,
        date:   { gte: startOfDay, lte: endOfDay },
        status: { not: "CANCELLED" },
      },
      include: includePeople(),
      orderBy: { time: "asc" },
    });

    const noShows = await getNoShowStatsForAppointments(todayAppointments, req.user.clinicId);

    const schedule = todayAppointments.map(apt => {
      const ref = patientFields(apt);
      return {
        id:              apt.id,
        patientId:       ref.patientId,
        clinicPatientId: ref.clinicPatientId,
        patientKey:      ref.patientKey,
        walkIn:          ref.walkIn,
        name:            ref.patientName,
        date:            apt.date,
        time:            formatTime(apt.time),
        reason:          apt.reason,
        notes:           apt.notes || null,
        status:          formatStatus(apt.status),
        ...noShowFields(noShows, patientKeyOf(apt)),
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        stats: {
          today:    todayCount,
          patients: totalPatients,
          pending:  pendingCount,
        },
        schedule,
      },
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

function formatTime(time) {
  if (!time) return "";
  // Bookings already store "09:00 AM"; only 24-hour values ("14:30") need converting.
  if (/\b(AM|PM)\b/i.test(time)) return time.trim();
  const [hours, minutes] = time.split(":");
  const h      = parseInt(hours);
  const ampm   = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 || 12;
  return `${hour12}:${minutes} ${ampm}`;
}

function formatStatus(status) {
  const map = {
    PENDING:   "Pending",
    CONFIRMED: "Confirmed",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
    MISSED:    "Missed",
    PAID:      "Paid",
  };
  return map[status] || status;
}