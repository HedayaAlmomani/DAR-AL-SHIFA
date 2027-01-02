import prisma from "../lib/prisma.js";
import bcryptjs from "bcryptjs";
import { recordAudit } from "../lib/audit.js";
import { notify } from "../lib/notify.js";
import { anonymizePatient, anonymizeDoctor } from "../lib/retention.js";
import { tenantWhere, isSuperAdmin, canAccessClinic, callerClinicId } from "../lib/tenant.js";
import { NO_SHOW_STATUS, REPEAT_NO_SHOW_THRESHOLD, getNoShowStats, noShowFields } from "../lib/noShows.js";
import { checkSeatAvailable } from "../lib/subscription.js";
import { issueAdminSession } from "../lib/adminSession.js";
import { isWalkIn, patientKeyOf, personName, personOf } from "../lib/patientRef.js";

const adminActor = (req) => ({
  actorType: "ADMIN",
  actorId:   req.user?.id ?? null,
  actorName: req.user?.email ?? null,
});

// POST /api/admin/login
export const adminLogin = async (req, res) => {
  const { email, password } = req.body;

  try {
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      return res.status(500).json({ success: false, message: "Internal server error" });
    }

    const admin = await prisma.admin.findUnique({ where: { email } });
    if (!admin) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    const isMatch = await bcryptjs.compare(password, admin.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    res.status(200).json({ success: true, ...issueAdminSession(admin) });
  } catch {
    res.status(500).json({ success: false, message: "Server error" });
  }
};

/// GET /api/admin/doctors?status=PENDING
export const getDoctors = async (req, res) => {
  const { status = "PENDING" } = req.query;

  const validStatuses = ["PENDING", "APPROVED", "REJECTED", "SUSPENDED"];
  if (!validStatuses.includes(status.toUpperCase())) {
    return res.status(400).json({ success: false, message: "Invalid status filter" });
  }

  try {
    const doctors = await prisma.doctor.findMany({
      where:   { status: status.toUpperCase(), ...tenantWhere(req) },
      select: {
        id:             true,
        clinicId:       true,
        firstName:      true,
        lastName:       true,
        email:          true,
        phone:          true,
        specialisation: true,
        experience:     true,
        status:         true,
        profileStatus:  true, // the walk-in form offers only doctors patients can book
        profilePhoto:   true,
        createdAt:      true,
        clinic:         { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.status(200).json({ success: true, doctors });
  } catch {
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// GET /api/admin/doctors/counts
export const getDoctorCounts = async (req, res) => {
  try {
    const scope = tenantWhere(req);
    const [pending, approved, rejected, pendingProfiles] = await Promise.all([
      prisma.doctor.count({ where: { status: "PENDING", ...scope } }),
      prisma.doctor.count({ where: { status: "APPROVED", ...scope } }),
      prisma.doctor.count({ where: { status: "REJECTED", ...scope } }),
      prisma.doctor.count({ where: { status: "APPROVED", profileStatus: "PENDING_REVIEW", ...scope } }),
    ]);

    res.status(200).json({
      success: true,
      counts: { pending, approved, rejected, pendingProfiles },
    });
  } catch {
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// PATCH /api/admin/doctors/:id/status
export const updateDoctorStatus = async (req, res) => {
  const { id }     = req.params;
  const { status } = req.body;

  if (!id || isNaN(parseInt(id))) {
    return res.status(400).json({ success: false, message: "Invalid doctor ID" });
  }

  if (!["APPROVED", "REJECTED"].includes(status)) {
    return res.status(400).json({ success: false, message: "Invalid status value" });
  }

  try {
    // A tenant admin may only act on a doctor in their own clinic.
    const existing = await prisma.doctor.findUnique({
      where: { id: parseInt(id) },
      select: { id: true, clinicId: true, status: true },
    });
    if (!existing || !canAccessClinic(req, existing.clinicId)) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    // An approved doctor uses one of the clinic's plan seats.
    if (status === "APPROVED" && existing.status !== "APPROVED") {
      const full = await checkSeatAvailable(existing.clinicId);
      if (full) return res.status(409).json(full);
    }

    const doctor = await prisma.doctor.update({
      where:  { id: parseInt(id) },
      data:   { status },
      select: { id: true, clinicId: true, firstName: true, lastName: true, status: true },
    });

    const approved = status === "APPROVED";
    await recordAudit({
      ...adminActor(req),
      clinicId:   doctor.clinicId,
      action:     approved ? "DOCTOR_APPROVED" : "DOCTOR_REJECTED",
      targetType: "Doctor",
      targetId:   doctor.id,
      details:    `Dr. ${doctor.firstName} ${doctor.lastName} was ${approved ? "approved" : "rejected"}`,
    });
    await notify({
      userType: "DOCTOR",
      userId:   doctor.id,
      clinicId: doctor.clinicId,
      type:     approved ? "DOCTOR_APPROVED" : "DOCTOR_REJECTED",
      title:    approved ? "Account approved" : "Account rejected",
      message:  approved
        ? "Your account has been approved. You can now complete your profile and receive appointments."
        : "Your account application was rejected. Please contact support for details.",
      link:     "/doctor/profile",
    });

    res.status(200).json({ success: true, doctor });
  } catch (err) {
    if (err.code === "P2025") {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// GET /api/admin/profiles?profileStatus=PENDING_REVIEW
export const getDoctorProfiles = async (req, res) => {
  const { profileStatus = "PENDING_REVIEW" } = req.query;

  const validStatuses = ["PENDING_REVIEW", "APPROVED", "REJECTED"];
  if (!validStatuses.includes(profileStatus)) {
    return res.status(400).json({ success: false, message: "Invalid profileStatus filter" });
  }

  try {
    const doctors = await prisma.doctor.findMany({
      where: {
        status:        "APPROVED",
        profileStatus: profileStatus,
        ...tenantWhere(req),
      },
      select: {
        id:              true,
        clinicId:        true,
        firstName:       true,
        lastName:        true,
        email:           true,
        phone:           true,
        specialisation:  true,
        experience:      true,
        profileStatus:   true,
        profilePhoto:    true,
        bio:             true,
        qualifications:  true,
        consultationFee: true,
        createdAt:       true,
        updatedAt:       true,
      },
      orderBy: { updatedAt: "desc" },
    });

    res.status(200).json({ success: true, doctors });
  } catch {
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// PATCH /api/admin/doctors/:id/profileStatus
export const updateDoctorProfileStatus = async (req, res) => {
  const { id }            = req.params;
  const { profileStatus } = req.body;

  if (!id || isNaN(parseInt(id))) {
    return res.status(400).json({ success: false, message: "Invalid doctor ID" });
  }

  if (!["APPROVED", "REJECTED"].includes(profileStatus)) {
    return res.status(400).json({ success: false, message: "Invalid profileStatus value" });
  }

  try {
    // A tenant admin may only act on a doctor in their own clinic.
    const existing = await prisma.doctor.findUnique({
      where: { id: parseInt(id) },
      select: { id: true, clinicId: true },
    });
    if (!existing || !canAccessClinic(req, existing.clinicId)) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    const doctor = await prisma.doctor.update({
      where:  { id: parseInt(id) },
      data:   { profileStatus },
      select: { id: true, clinicId: true, firstName: true, lastName: true, profileStatus: true },
    });

    const approved = profileStatus === "APPROVED";
    await recordAudit({
      ...adminActor(req),
      clinicId:   doctor.clinicId,
      action:     approved ? "DOCTOR_PROFILE_APPROVED" : "DOCTOR_PROFILE_REJECTED",
      targetType: "Doctor",
      targetId:   doctor.id,
      details:    `Profile of Dr. ${doctor.firstName} ${doctor.lastName} was ${approved ? "approved" : "rejected"}`,
    });
    await notify({
      userType: "DOCTOR",
      userId:   doctor.id,
      clinicId: doctor.clinicId,
      type:     approved ? "DOCTOR_PROFILE_APPROVED" : "DOCTOR_PROFILE_REJECTED",
      title:    approved ? "Profile approved" : "Profile needs changes",
      message:  approved
        ? "Your profile has been approved and is now visible to patients."
        : "Your profile was not approved. Please review and resubmit it.",
      link:     "/doctor/profile",
    });

    res.status(200).json({ success: true, doctor });
  } catch (err) {
    if (err.code === "P2025") {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }
    res.status(500).json({ success: false, message: "Server error" });
  }
};

// GET /api/admin/patients
export const getPatients = async (req, res) => {
  const { search = "" } = req.query;
  // Patients are global accounts: a clinic admin sees only those with an
  // appointment in their clinic; a super-admin sees everyone (or ?clinicId=).
  const clinicId = tenantWhere(req).clinicId;

  try {
    const patients = await prisma.patient.findMany({
      where: {
        ...(search && {
          OR: [
            { firstName: { contains: search, mode: "insensitive" } },
            { lastName:  { contains: search, mode: "insensitive" } },
            { email:     { contains: search, mode: "insensitive" } },
          ],
        }),
        ...(clinicId && { appointments: { some: { clinicId } } }),
      },
      select: {
        id:        true,
        firstName: true,
        lastName:  true,
        email:     true,
        phone:     true,
        status:    true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    // No-show records within the admin's clinic (all clinics for a super-admin).
    const noShows = await getNoShowStats(patients.map((p) => p.id), clinicId ?? null);

    const formatted = patients.map((p) => ({
      id:     p.id,
      name:   `${p.firstName} ${p.lastName}`,
      email:  p.email,
      phone:  p.phone,
      status: p.status,
      joined: p.createdAt,
      ...noShowFields(noShows, p.id),
    }));

    return res.status(200).json({ success: true, patients: formatted });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// GET /api/admin/no-shows
// Every appointment a doctor marked as a no-show (newest first), plus a per-patient
// summary so clinic staff can spot patients who repeatedly miss appointments.
export const getNoShows = async (req, res) => {
  try {
    const records = await prisma.appointment.findMany({
      where:   { status: NO_SHOW_STATUS, ...tenantWhere(req) },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      select: {
        id:        true,
        date:      true,
        time:      true,
        reason:    true,
        updatedAt: true,
        clinicId:  true,
        source:          true,
        patientId:       true,
        clinicPatientId: true,
        patient:       { select: { id: true, firstName: true, lastName: true, email: true, phone: true, status: true } },
        clinicPatient: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        doctor:  { select: { id: true, firstName: true, lastName: true, specialisation: true } },
      },
    });

    // Grouped per patient: an account, or a clinic patient file (walk-in) that has no account.
    const byPatient = new Map();
    for (const r of records) {
      const key    = patientKeyOf(r);
      const person = personOf(r);
      const entry = byPatient.get(key) || {
        patientId:       r.patientId ?? null,
        clinicPatientId: r.clinicPatientId ?? null,
        patientKey:      key,
        walkIn:          isWalkIn(r),
        name:            personName(person),
        email:           person?.email ?? null,
        phone:           person?.phone ?? null,
        status:          r.patient?.status ?? null,
        noShowCount:     0,
        lastNoShowAt:    r.date,
      };
      entry.noShowCount += 1;
      if (new Date(r.date) > new Date(entry.lastNoShowAt)) entry.lastNoShowAt = r.date;
      byPatient.set(key, entry);
    }

    const patients = [...byPatient.values()]
      .map((p) => ({ ...p, repeatNoShow: p.noShowCount >= REPEAT_NO_SHOW_THRESHOLD }))
      .sort((a, b) => b.noShowCount - a.noShowCount || new Date(b.lastNoShowAt) - new Date(a.lastNoShowAt));

    return res.status(200).json({
      success:   true,
      threshold: REPEAT_NO_SHOW_THRESHOLD,
      clinicId:  callerClinicId(req),
      summary: {
        totalNoShows:    records.length,
        patients:        patients.length,
        repeatNoShows:   patients.filter((p) => p.repeatNoShow).length,
      },
      patients,
      records: records.map((r) => ({
        appointmentId:  r.id,
        date:           r.date,
        time:           r.time,
        reason:         r.reason,
        markedAt:       r.updatedAt,
        patientId:       r.patientId ?? null,
        clinicPatientId: r.clinicPatientId ?? null,
        patientKey:      patientKeyOf(r),
        walkIn:          isWalkIn(r),
        patientName:     personName(personOf(r)),
        patientEmail:    personOf(r)?.email ?? null,
        patientPhone:    personOf(r)?.phone ?? null,
        doctorId:       r.doctor.id,
        doctorName:     `Dr. ${r.doctor.firstName} ${r.doctor.lastName}`,
        specialisation: r.doctor.specialisation,
      })),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// PATCH /api/admin/patients/:id/suspend (super-admin only: patient accounts are global)
export const togglePatientStatus = async (req, res) => {
  const { id } = req.params;

  if (!id || isNaN(parseInt(id))) {
    return res.status(400).json({ success: false, message: "Invalid patient ID" });
  }

  // Only platform super-admins manage global patient accounts.
  if (!isSuperAdmin(req)) {
    return res.status(403).json({ success: false, message: "Only platform administrators can manage patient accounts" });
  }

  try {
    const patient = await prisma.patient.findUnique({
      where: { id: parseInt(id) },
    });

    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    const newStatus = patient.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE";

    await prisma.patient.update({
      where: { id: parseInt(id) },
      data:  { status: newStatus },
    });

    await recordAudit({
      ...adminActor(req),
      clinicId:   null, // platform-level action
      action:     newStatus === "SUSPENDED" ? "PATIENT_SUSPENDED" : "PATIENT_ACTIVATED",
      targetType: "Patient",
      targetId:   parseInt(id),
      details:    `${patient.firstName} ${patient.lastName} was ${newStatus === "SUSPENDED" ? "suspended" : "activated"}`,
    });

    return res.status(200).json({
      success: true,
      message: `Patient ${newStatus === "SUSPENDED" ? "suspended" : "activated"} successfully`,
      status:  newStatus,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// DELETE /api/admin/patients/:id (super-admin only: patient accounts are global)
export const deletePatient = async (req, res) => {
  const { id } = req.params;

  if (!id || isNaN(parseInt(id))) {
    return res.status(400).json({ success: false, message: "Invalid patient ID" });
  }

  // Only platform super-admins manage global patient accounts.
  if (!isSuperAdmin(req)) {
    return res.status(403).json({ success: false, message: "Only platform administrators can delete patient accounts" });
  }

  try {
    const patient = await prisma.patient.findUnique({
      where: { id: parseInt(id) },
    });

    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    // Anonymize in place and retain medical/financial records (see retention.js).
    await anonymizePatient(prisma, parseInt(id), adminActor(req), { selfInitiated: false });

    return res.status(200).json({
      success: true,
      message: "Patient deleted successfully",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// GET /api/admin/patients/logs  (legacy admin activity feed, now backed by AuditLog)
export const getAdminLogs = async (req, res) => {
  try {
    const logs = await prisma.auditLog.findMany({
      where:   { actorType: "ADMIN", ...tenantWhere(req) },
      orderBy: { createdAt: "desc" },
      take:    50,
    });

    const formatted = logs.map((log) => ({
      id:        log.id,
      action:    log.details || log.action,
      target:    log.targetType ? `${log.targetType} #${log.targetId}` : null,
      adminName: log.actorName || "Admin",
      createdAt: log.createdAt,
    }));

    return res.status(200).json({ success: true, logs: formatted });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// GET /api/admin/audit-logs  (comprehensive audit trail across all actor types)
export const getAuditLogs = async (req, res) => {
  try {
    const { actorType, action, take } = req.query;
    const where = { ...tenantWhere(req) };
    if (actorType) where.actorType = String(actorType).toUpperCase();
    if (action)    where.action    = String(action);

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take:    Math.min(parseInt(take, 10) || 100, 200),
    });

    return res.status(200).json({ success: true, logs });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
// PATCH /api/admin/doctors/:id/suspend
export const toggleDoctorStatus = async (req, res) => {
  const { id } = req.params;

  if (!id || isNaN(parseInt(id))) {
    return res.status(400).json({ success: false, message: "Invalid doctor ID" });
  }

  try {
    const doctor = await prisma.doctor.findUnique({
      where: { id: parseInt(id) },
    });

    if (!doctor || !canAccessClinic(req, doctor.clinicId)) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    const newStatus = doctor.status === "APPROVED" ? "SUSPENDED" : "APPROVED";

    // Reactivating takes a plan seat again.
    if (newStatus === "APPROVED") {
      const full = await checkSeatAvailable(doctor.clinicId);
      if (full) return res.status(409).json(full);
    }

    const updated = await prisma.doctor.update({
      where: { id: parseInt(id) },
      data:  { status: newStatus },
    });

    await recordAudit({
      ...adminActor(req),
      clinicId:   doctor.clinicId,
      action:     newStatus === "SUSPENDED" ? "DOCTOR_SUSPENDED" : "DOCTOR_ACTIVATED",
      targetType: "Doctor",
      targetId:   parseInt(id),
      details:    `Dr. ${doctor.firstName} ${doctor.lastName} was ${newStatus === "SUSPENDED" ? "suspended" : "activated"}`,
    });

    return res.status(200).json({
      success: true,
      message: `Doctor ${newStatus === "SUSPENDED" ? "suspended" : "activated"} successfully`,
      status:  newStatus,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// DELETE /api/admin/doctors/:id
export const deleteDoctor = async (req, res) => {
  const { id } = req.params;

  if (!id || isNaN(parseInt(id))) {
    return res.status(400).json({ success: false, message: "Invalid doctor ID" });
  }

  try {
    const doctor = await prisma.doctor.findUnique({
      where: { id: parseInt(id) },
    });

    if (!doctor || !canAccessClinic(req, doctor.clinicId)) {
      return res.status(404).json({ success: false, message: "Doctor not found" });
    }

    // Blocked slots are scheduling data, safe to remove; appointments/payments/
    // reviews are retained. Anonymize the doctor in place (see retention.js).
    await prisma.blockedSlot.deleteMany({ where: { doctorId: parseInt(id) } });
    await anonymizeDoctor(prisma, parseInt(id), { ...adminActor(req), clinicId: doctor.clinicId });

    return res.status(200).json({
      success: true,
      message: "Doctor deleted successfully",
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};