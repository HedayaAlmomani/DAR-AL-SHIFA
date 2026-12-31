import prisma from "../lib/prisma.js";
import { NO_SHOW_STATUS, REPEAT_NO_SHOW_THRESHOLD } from "../lib/noShows.js";

// GET /api/patient/profile
export const getPatientProfile = async (req, res) => {
  try {
    const patient = await prisma.patient.findUnique({
      where: { id: req.user.id },
      select: {
        id:          true,
        firstName:   true,
        lastName:    true,
        email:       true,
        phone:       true,
        address:     true,
        dateOfBirth: true,
        createdAt:   true,
      },
    });

    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    // Appointments the patient did not attend (marked as no-show by the doctor).
    const missed = await prisma.appointment.findMany({
      where:   { patientId: req.user.id, status: NO_SHOW_STATUS },
      orderBy: { date: "desc" },
      select: {
        id:   true,
        date: true,
        time: true,
        doctor: { select: { firstName: true, lastName: true, specialisation: true } },
      },
    });

    return res.status(200).json({
      success: true,
      patient: {
        ...patient,
        noShowCount:  missed.length,
        repeatNoShow: missed.length >= REPEAT_NO_SHOW_THRESHOLD,
        noShows: missed.slice(0, 10).map((a) => ({
          appointmentId:  a.id,
          date:           a.date,
          time:           a.time,
          doctorName:     `Dr. ${a.doctor.firstName} ${a.doctor.lastName}`,
          specialisation: a.doctor.specialisation,
        })),
      },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PUT /api/patient/profile
export const updatePatientProfile = async (req, res) => {
  const { firstName, lastName, phone, address, dateOfBirth } = req.body;

  try {
    const patient = await prisma.patient.findUnique({
      where: { id: req.user.id },
    });

    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    const updated = await prisma.patient.update({
      where: { id: req.user.id },
      data: {
        ...(firstName   !== undefined && { firstName }),
        ...(lastName    !== undefined && { lastName }),
        ...(phone       !== undefined && { phone }),
        ...(address     !== undefined && { address }),
        ...(dateOfBirth !== undefined && { dateOfBirth: new Date(dateOfBirth) }),
      },
      select: {
        id:          true,
        firstName:   true,
        lastName:    true,
        email:       true,
        phone:       true,
        address:     true,
        dateOfBirth: true,
        updatedAt:   true,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      patient: updated,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};