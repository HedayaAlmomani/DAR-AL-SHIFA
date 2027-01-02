import prisma from "../lib/prisma.js";
import {
  LISTED_DOCTOR,
  PUBLIC_CLINIC_SELECT,
  PUBLIC_DOCTOR_SELECT,
  summariseClinic,
  withRatings,
} from "../lib/publicDirectory.js";
import { bookableClinicWhere } from "../lib/subscription.js";

// Slugs are lowercase words joined by dashes (see Clinic.slug).
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// GET /api/clinics (public): bookable clinics (approved, with a running trial or
// subscription) that have at least one listed doctor.
export const getPublicClinics = async (req, res) => {
  try {
    const clinics = await prisma.clinic.findMany({
      where:   { ...bookableClinicWhere(), doctors: { some: LISTED_DOCTOR } },
      select:  {
        ...PUBLIC_CLINIC_SELECT,
        doctors: { where: LISTED_DOCTOR, select: { id: true, specialisation: true } },
      },
      orderBy: { name: "asc" },
    });

    // One grouped query for every clinic's rating, counting only reviews of
    // doctors that are still listed.
    const listedIds = clinics.flatMap((c) => c.doctors.map((d) => d.id));
    const grouped = listedIds.length
      ? await prisma.review.groupBy({
          by:     ["clinicId"],
          where:  { doctorId: { in: listedIds } },
          _avg:   { rating: true },
          _count: { rating: true },
        })
      : [];
    const byClinic = new Map(grouped.map((g) => [g.clinicId, g]));

    const result = clinics.map(({ doctors, ...clinic }) => ({
      ...clinic,
      ...summariseClinic(doctors, byClinic.get(clinic.id)),
    }));

    return res.status(200).json({ success: true, clinics: result });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/auth/doctor/clinics (public): the clinics a doctor can choose on the
// registration form. The same clinics as the directory (approved by the platform,
// with a running trial or subscription) but with or without approved doctors, so
// a new clinic can get its first doctor.
export const getDoctorSignupClinics = async (_req, res) => {
  try {
    const clinics = await prisma.clinic.findMany({
      where:   bookableClinicWhere(),
      select:  { id: true, slug: true, name: true, nameAr: true, city: true },
      orderBy: { name: "asc" },
    });
    return res.status(200).json({ success: true, clinics });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// GET /api/clinics/:slug (public): one bookable clinic with its listed doctors.
export const getPublicClinic = async (req, res) => {
  const slug = String(req.params.slug ?? "").toLowerCase();
  if (!SLUG_RE.test(slug) || slug.length > 80) {
    return res.status(404).json({ success: false, message: "Clinic not found" });
  }

  try {
    const clinic = await prisma.clinic.findFirst({
      where:  { slug, ...bookableClinicWhere() },
      select: PUBLIC_CLINIC_SELECT,
    });
    if (!clinic) {
      return res.status(404).json({ success: false, message: "Clinic not found" });
    }

    const doctors = await prisma.doctor.findMany({
      where:   { ...LISTED_DOCTOR, clinicId: clinic.id },
      select:  PUBLIC_DOCTOR_SELECT,
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });
    const rated = await withRatings(doctors);

    const stats = doctors.length
      ? await prisma.review.aggregate({
          where:  { doctorId: { in: doctors.map((d) => d.id) } },
          _avg:   { rating: true },
          _count: { rating: true },
        })
      : null;

    return res.status(200).json({
      success: true,
      clinic:  { ...clinic, ...summariseClinic(doctors, stats) },
      doctors: rated,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};
