import prisma from "../lib/prisma.js";
import { validationResult } from "express-validator";
import { getDoctorRatingSummary } from "./review.controller.js";
import { CLINIC_LABEL_SELECT, PUBLIC_DOCTOR_SELECT, listedDoctorWhere, withRatings } from "../lib/publicDirectory.js";
import { normaliseCity } from "../lib/jordanCities.js";
import { findSpecialty, unknownSpecialtyResponse } from "../lib/specialties.js";

// GET /api/doctor/profile
export const getProfile = async (req, res) => {
  try {
    const doctor = await prisma.doctor.findUnique({
      where: { id: req.user.id },
      select: {
        id:             true,
        firstName:      true,
        lastName:       true,
        email:          true,
        phone:          true,
        specialisation: true,
        status:         true,
        profileStatus:  true,      // ← NEW
        profilePhoto:   true,
        bio:            true,
        qualifications: true,
        experience:     true,
        consultationFee:true,
        createdAt:      true,
        updatedAt:      true,
      },
    });

    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    return res.status(200).json({ success: true, doctor });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// PUT /api/doctor/profile
export const updateProfile = async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, errors: errors.array() });
  }

  try {
    const doctor = await prisma.doctor.findUnique({
      where: { id: req.user.id },
    });

    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    // Block profile update if account not approved
    if (doctor.status !== "APPROVED") {
      return res.status(403).json({
        success: false,
        message: "Your account must be approved before submitting your profile.",
      });
    }

    // Block re-submission if profile is already under review
    if (doctor.profileStatus === "PENDING_REVIEW") {
      return res.status(403).json({
        success: false,
        message: "Your profile is already under review. Please wait for admin approval.",
      });
    }

    const {
      profilePhoto,
      bio,
      qualifications,
      experience,
      consultationFee,
      specialisation,
    } = req.body;

    // An already-approved doctor stays live (and searchable/bookable) when they
    // edit their profile. Only a first submission or a resubmission after
    // rejection goes back into the review queue.
    const nextProfileStatus =
      doctor.profileStatus === "APPROVED" ? "APPROVED" : "PENDING_REVIEW";

    // The speciality must be one admins have added (stored with its exact name).
    let specialtyName;
    if (specialisation !== undefined) {
      const specialty = await findSpecialty(specialisation);
      if (!specialty) return res.status(400).json(unknownSpecialtyResponse);
      specialtyName = specialty.name;
    }

    const updatedDoctor = await prisma.doctor.update({
      where: { id: req.user.id },
      data: {
        ...(profilePhoto    !== undefined && { profilePhoto }),
        ...(bio             !== undefined && { bio }),
        ...(qualifications  !== undefined && { qualifications }),
        ...(experience      !== undefined && { experience }),
        ...(consultationFee !== undefined && { consultationFee: parseFloat(consultationFee) }),
        ...(specialtyName   !== undefined && { specialisation: specialtyName }),
        profileStatus: nextProfileStatus,
      },
      select: {
        id:             true,
        firstName:      true,
        lastName:       true,
        email:          true,
        phone:          true,
        specialisation: true,
        status:         true,
        profileStatus:  true,
        profilePhoto:   true,
        bio:            true,
        qualifications: true,
        experience:     true,
        consultationFee:true,
        updatedAt:      true,
      },
    });

    return res.status(200).json({
      success: true,
      message: nextProfileStatus === "APPROVED"
        ? "Profile updated successfully."
        : "Profile submitted for review successfully.",
      doctor: updatedDoctor,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/doctors/:id (public - only account APPROVED + profile APPROVED)
export const getPublicDoctorProfile = async (req, res) => {
  const { id } = req.params;
  const parsedId = parseInt(id);

  if (!Number.isInteger(parsedId) || parsedId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid doctor ID" });
  }

  try {
    const doctor = await prisma.doctor.findFirst({
      // Approved account and profile, in a clinic patients can book right now.
      where: { id: parsedId, ...listedDoctorWhere() },
      select: {
        id:             true,
        firstName:      true,
        lastName:       true,
        specialisation: true,
        profilePhoto:   true,
        bio:            true,
        qualifications: true,
        experience:     true,
        consultationFee:true,
        clinic:         { select: CLINIC_LABEL_SELECT },
      },
    });

    if (!doctor) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    // Attach real, DB-derived rating summary (no fabricated numbers).
    const rating = await getDoctorRatingSummary(parsedId);

    return res.status(200).json({ success: true, doctor: { ...doctor, ...rating } });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/doctors (public - list approved doctors)
// Filters combine (AND): ?city=<Jordanian city> &clinic=<slug> &specialisation=<name> &search=<name>.
// Only doctors of clinics patients can book right now (approved clinic with a
// running trial or subscription) are listed.
export const getApprovedDoctors = async (req, res) => {
  const text = (v) => (typeof v === "string" ? v.trim() : "");
  const search = text(req.query.search);
  const specialisation = text(req.query.specialisation);
  const clinic = text(req.query.clinic).toLowerCase();
  const cityParam = text(req.query.city);
  const city = cityParam ? normaliseCity(cityParam) : null;

  if (cityParam && !city) {
    return res.status(400).json({ success: false, message: "Unknown city" });
  }

  const clinicWhere = {
    ...(clinic && { slug: clinic }),
    ...(city && { city }),
  };

  try {
    const doctors = await prisma.doctor.findMany({
      where: {
        ...listedDoctorWhere(new Date(), clinicWhere),
        ...(specialisation && { specialisation }),
        ...(search && {
          OR: [
            { firstName: { contains: search, mode: "insensitive" } },
            { lastName:  { contains: search, mode: "insensitive" } },
          ],
        }),
      },
      select: PUBLIC_DOCTOR_SELECT,
      orderBy: { createdAt: "desc" },
    });

    // Real rating summary per doctor in a single grouped query (no N+1, no fakes).
    return res.status(200).json({ success: true, doctors: await withRatings(doctors) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};