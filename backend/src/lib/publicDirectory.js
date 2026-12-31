import prisma from "./prisma.js";
import { bookableClinicWhere } from "./subscription.js";

// What makes a doctor visible to the public: an approved account with an
// approved profile. Shared by /api/doctors and /api/clinics so both list the
// same people.
export const LISTED_DOCTOR = { status: "APPROVED", profileStatus: "APPROVED" };

// A listed doctor whose clinic patients can book right now (clinic approved,
// trial or subscription running). Built per request because it depends on the time.
export const listedDoctorWhere = (now = new Date(), clinicExtra = {}) => ({
  ...LISTED_DOCTOR,
  clinic: { ...clinicExtra, ...bookableClinicWhere(now) },
});

// Clinic fields that are safe to show to anyone.
export const PUBLIC_CLINIC_SELECT = {
  id:            true,
  slug:          true,
  name:          true,
  nameAr:        true,
  description:   true,
  descriptionAr: true,
  city:          true,
  address:       true,
  addressAr:     true,
  phone:         true,
  email:         true,
};

// The short clinic label attached to every public doctor.
export const CLINIC_LABEL_SELECT = { id: true, slug: true, name: true, nameAr: true, city: true };

// Doctor fields shown on public cards (lists).
export const PUBLIC_DOCTOR_SELECT = {
  id:              true,
  firstName:       true,
  lastName:        true,
  specialisation:  true,
  profilePhoto:    true,
  bio:             true,
  experience:      true,
  consultationFee: true,
  clinic:          { select: CLINIC_LABEL_SELECT },
};

const roundRating = (avg) => (avg ? Math.round(avg * 100) / 100 : 0);

// Adds averageRating + reviewCount to each doctor with one grouped query
// (no N+1, and only real review rows count).
export const withRatings = async (doctors) => {
  const ids = doctors.map((d) => d.id);
  const grouped = ids.length
    ? await prisma.review.groupBy({
        by:     ["doctorId"],
        where:  { doctorId: { in: ids } },
        _avg:   { rating: true },
        _count: { rating: true },
      })
    : [];
  const byDoctor = new Map(grouped.map((g) => [g.doctorId, g]));
  return doctors.map((d) => {
    const g = byDoctor.get(d.id);
    return { ...d, averageRating: roundRating(g?._avg.rating), reviewCount: g?._count.rating ?? 0 };
  });
};

// Clinic-level summary from its listed doctors: how many, which specialities,
// and the average of all their reviews (weighted by review, not by doctor).
export const summariseClinic = (doctors, reviewStats) => ({
  doctorCount:     doctors.length,
  specialisations: [...new Set(doctors.map((d) => d.specialisation).filter(Boolean))].sort(),
  averageRating:   roundRating(reviewStats?._avg.rating),
  reviewCount:     reviewStats?._count.rating ?? 0,
});
