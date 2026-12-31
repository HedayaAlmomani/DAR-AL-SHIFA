import prisma from "../lib/prisma.js";

// Average rating + count for a doctor. Shared by review and public profile
// endpoints so ratings shown anywhere come from real review rows.
export const getDoctorRatingSummary = async (doctorId) => {
  const agg = await prisma.review.aggregate({
    where: { doctorId },
    _avg:  { rating: true },
    _count: { rating: true },
  });
  return {
    averageRating: agg._avg.rating ? Number(agg._avg.rating.toFixed(2)) : 0,
    reviewCount:   agg._count.rating,
  };
};

// Whether a patient is eligible to review a doctor: they must have at least one
// COMPLETED appointment with that doctor and not have reviewed them already.
const eligibilityFor = async (patientId, doctorId) => {
  const [completed, existing] = await Promise.all([
    prisma.appointment.findFirst({ where: { patientId, doctorId, status: "COMPLETED" } }),
    prisma.review.findUnique({ where: { doctorId_patientId: { doctorId, patientId } } }),
  ]);
  return { hasCompleted: Boolean(completed), alreadyReviewed: Boolean(existing) };
};

// POST /api/reviews   (patient only)
export const submitReview = async (req, res) => {
  const patientId = req.user.id;
  const doctorId  = parseInt(req.body.doctorId);
  const rating    = Number(req.body.rating);
  const comment   = typeof req.body.comment === "string" ? req.body.comment.trim() : null;

  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid doctor ID" });
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ success: false, message: "Rating must be a whole number between 1 and 5" });
  }
  if (comment && comment.length > 1000) {
    return res.status(400).json({ success: false, message: "Comment is too long (max 1000 characters)" });
  }

  const { hasCompleted, alreadyReviewed } = await eligibilityFor(patientId, doctorId);
  if (!hasCompleted) {
    return res.status(403).json({
      success: false,
      message: "You can only review a doctor after completing an appointment with them.",
    });
  }
  if (alreadyReviewed) {
    return res.status(409).json({ success: false, message: "You have already reviewed this doctor." });
  }

  // The review belongs to the doctor's clinic (derived, not from input).
  const doctor = await prisma.doctor.findUnique({
    where: { id: doctorId },
    select: { clinicId: true },
  });
  if (!doctor) {
    return res.status(404).json({ success: false, message: "Doctor not found" });
  }

  try {
    const review = await prisma.review.create({
      data: { clinicId: doctor.clinicId, doctorId, patientId, rating, comment: comment || null },
    });
    return res.status(201).json({ success: true, message: "Review submitted", review });
  } catch (err) {
    // Concurrent duplicate: the unique (doctorId, patientId) index rejects it.
    if (err.code === "P2002") {
      return res.status(409).json({ success: false, message: "You have already reviewed this doctor." });
    }
    throw err;
  }
};

// GET /api/reviews/doctor/:doctorId   (public)
export const getDoctorReviews = async (req, res) => {
  const doctorId = parseInt(req.params.doctorId);
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid doctor ID" });
  }

  const [reviews, summary] = await Promise.all([
    prisma.review.findMany({
      where:   { doctorId },
      orderBy: { createdAt: "desc" },
      include: { patient: { select: { firstName: true, lastName: true } } },
    }),
    getDoctorRatingSummary(doctorId),
  ]);

  const formatted = reviews.map((r) => ({
    id:          r.id,
    rating:      r.rating,
    comment:     r.comment,
    createdAt:   r.createdAt,
    // Only a first name + last initial, to avoid exposing full patient identity.
    patientName: `${r.patient.firstName} ${(r.patient.lastName || "").charAt(0)}.`.trim(),
  }));

  return res.status(200).json({ success: true, ...summary, reviews: formatted });
};

// GET /api/reviews/doctor/:doctorId/eligibility   (patient only)
export const getReviewEligibility = async (req, res) => {
  const doctorId = parseInt(req.params.doctorId);
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    return res.status(400).json({ success: false, message: "Invalid doctor ID" });
  }
  const { hasCompleted, alreadyReviewed } = await eligibilityFor(req.user.id, doctorId);
  return res.status(200).json({
    success: true,
    canReview: hasCompleted && !alreadyReviewed,
    hasCompleted,
    alreadyReviewed,
  });
};
