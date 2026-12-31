import prisma from "./prisma.js";

// Tenant-scoping helpers. The golden rule: a clinic is NEVER taken from request
// input — it is derived from the authenticated user (req.user), which the auth
// middleware populates from the database on every request.
//
// Roles:
//   - super-admin (admin + isSuperAdmin): unrestricted; may optionally narrow
//     results with a ?clinicId=<n> query param (read-only convenience).
//   - tenant admin / doctor: locked to their own clinic (req.user.clinicId).
//   - patient: global account with no clinic; their own records can span
//     clinics, so no clinic filter is applied (queries are scoped by patientId).

export const isSuperAdmin = (req) =>
  req.user?.role === "admin" && req.user?.isSuperAdmin === true;

// A Prisma `where` fragment that restricts rows to the caller's clinic.
// Returns {} when the caller is unrestricted (super-admin or patient).
export const tenantWhere = (req, field = "clinicId") => {
  if (isSuperAdmin(req)) {
    const q = parseInt(req.query?.clinicId, 10);
    return Number.isInteger(q) && q > 0 ? { [field]: q } : {};
  }
  const clinicId = req.user?.clinicId;
  return clinicId ? { [field]: clinicId } : {};
};

// The clinic a staff member is locked to, or null when unrestricted.
export const callerClinicId = (req) =>
  isSuperAdmin(req) ? null : (req.user?.clinicId ?? null);

// True when `resourceClinicId` is visible to the caller. Super-admins see all;
// everyone else only their own clinic. Used to guard single-record access so a
// tenant admin cannot read/modify another clinic's doctor, appointment, etc.
export const canAccessClinic = (req, resourceClinicId) => {
  if (isSuperAdmin(req)) return true;
  const own = req.user?.clinicId ?? null;
  return own != null && own === resourceClinicId;
};

export const getDefaultClinicId = async () => {
  const def = await prisma.clinic.findUnique({ where: { slug: "default" } });
  return def?.id ?? null;
};

// Clinics a doctor may apply to: approved ones, and newly registered ones still
// awaiting approval (their admin shares a join link while setting up).
const JOINABLE_STATUSES = ["ACTIVE", "PENDING"];

// Resolve which clinic a public signup (e.g. a doctor applying) joins. This is
// the ONE place request input picks a clinic, and it is only an application —
// access is still gated by the clinic admin's approval. Falls back to the
// default clinic so existing single-tenant flows keep working.
export const resolveSignupClinic = async ({ clinicId, clinicSlug } = {}) => {
  if (clinicId != null && clinicId !== "") {
    const id = Number(clinicId);
    if (!Number.isInteger(id) || id <= 0) return null;
    const c = await prisma.clinic.findUnique({ where: { id } });
    if (c && JOINABLE_STATUSES.includes(c.status)) return c.id;
    return null; // explicit but invalid clinic → caller rejects
  }
  if (clinicSlug) {
    const c = await prisma.clinic.findUnique({ where: { slug: String(clinicSlug).toLowerCase() } });
    if (c && JOINABLE_STATUSES.includes(c.status)) return c.id;
    return null;
  }
  return getDefaultClinicId();
};
