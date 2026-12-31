import prisma from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
import { listedDoctorWhere } from "../lib/publicDirectory.js";
import { tenantWhere } from "../lib/tenant.js";
import { NAME_MAX, cleanName, findSpecialty } from "../lib/specialties.js";

const SELECT = { id: true, name: true, nameAr: true };
const HAS_LETTER = /\p{L}/u;

const adminActor = (req) => ({
  actorType: "ADMIN",
  actorId:   req.user?.id ?? null,
  actorName: req.user?.email ?? null,
});

const byName = (a, b) => a.name.localeCompare(b.name);
const withCount = ({ _count, ...s }) => ({ ...s, doctorCount: _count?.doctors ?? 0 });

// Checks a submitted { name, nameAr }. `partial` allows leaving either out (PATCH).
// Returns { data, errors } where errors use the same shape as the validation middleware.
const readBody = (body = {}, { partial = false } = {}) => {
  const errors = [];
  const data = {};

  if (!partial || body.name !== undefined) {
    const name = cleanName(body.name);
    if (!name) errors.push({ field: "name", message: "Name is required" });
    else if (name.length < 2 || name.length > NAME_MAX) {
      errors.push({ field: "name", message: `Name must be 2 to ${NAME_MAX} characters` });
    } else if (!HAS_LETTER.test(name)) errors.push({ field: "name", message: "Name must contain letters" });
    else data.name = name;
  }

  if (body.nameAr !== undefined) {
    if (body.nameAr !== null && typeof body.nameAr !== "string") {
      errors.push({ field: "nameAr", message: "Arabic name must be text" });
    } else {
      const nameAr = cleanName(body.nameAr ?? "");
      if (nameAr.length > NAME_MAX) errors.push({ field: "nameAr", message: `Arabic name must be at most ${NAME_MAX} characters` });
      else if (nameAr && !HAS_LETTER.test(nameAr)) errors.push({ field: "nameAr", message: "Arabic name must contain letters" });
      else data.nameAr = nameAr || null;
    }
  }

  return { data, errors };
};

const duplicateResponse = (name) => ({
  success: false,
  message: `A speciality named "${name}" already exists`,
  errors: [{ field: "name", message: `A speciality named "${name}" already exists` }],
});

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// GET /api/specialties — public: every speciality, with how many listed doctors have it.
export const getSpecialties = async (_req, res) => {
  try {
    const rows = await prisma.specialty.findMany({
      select: { ...SELECT, _count: { select: { doctors: { where: listedDoctorWhere() } } } },
    });
    return res.status(200).json({ success: true, specialties: rows.map(withCount).sort(byName) });
  } catch (err) {
    console.error("getSpecialties error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// GET /api/admin/specialties — every speciality with its doctor accounts
// (a clinic admin counts only their own clinic's doctors).
export const getAdminSpecialties = async (req, res) => {
  try {
    const rows = await prisma.specialty.findMany({
      select: { ...SELECT, createdAt: true, updatedAt: true, _count: { select: { doctors: { where: tenantWhere(req) } } } },
    });
    return res.status(200).json({ success: true, specialties: rows.map(withCount).sort(byName) });
  } catch (err) {
    console.error("getAdminSpecialties error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// POST /api/admin/specialties — super-admin only.
export const createSpecialty = async (req, res) => {
  const { data, errors } = readBody(req.body);
  if (errors.length) return res.status(400).json({ success: false, message: errors[0].message, errors });

  try {
    const existing = await findSpecialty(data.name);
    if (existing) return res.status(409).json(duplicateResponse(existing.name));

    const specialty = await prisma.specialty.create({ data, select: SELECT });
    await recordAudit({
      ...adminActor(req),
      action:     "SPECIALTY_CREATED",
      targetType: "Specialty",
      targetId:   specialty.id,
      details:    `Added the speciality "${specialty.name}"`,
    });
    return res.status(201).json({ success: true, specialty: { ...specialty, doctorCount: 0 } });
  } catch (err) {
    if (err.code === "P2002") return res.status(409).json(duplicateResponse(data.name));
    console.error("createSpecialty error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// PATCH /api/admin/specialties/:id — super-admin only. A new name also applies to
// every doctor with this speciality (the database cascades the rename).
export const updateSpecialty = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid speciality id" });

  const { data, errors } = readBody(req.body, { partial: true });
  if (errors.length) return res.status(400).json({ success: false, message: errors[0].message, errors });
  if (!Object.keys(data).length) {
    return res.status(400).json({ success: false, message: "Nothing to update: send name and/or nameAr" });
  }

  try {
    const current = await prisma.specialty.findUnique({ where: { id }, select: SELECT });
    if (!current) return res.status(404).json({ success: false, message: "Speciality not found" });

    if (data.name && data.name !== current.name) {
      const clash = await findSpecialty(data.name);
      if (clash && clash.id !== id) return res.status(409).json(duplicateResponse(clash.name));
    }

    const specialty = await prisma.specialty.update({
      where:  { id },
      data,
      select: { ...SELECT, _count: { select: { doctors: true } } },
    });

    const changes = [];
    if (data.name !== undefined && data.name !== current.name) changes.push(`renamed "${current.name}" to "${specialty.name}"`);
    if (data.nameAr !== undefined && data.nameAr !== current.nameAr) changes.push("changed the Arabic name");
    await recordAudit({
      ...adminActor(req),
      action:     "SPECIALTY_UPDATED",
      targetType: "Specialty",
      targetId:   id,
      details:    `Speciality "${specialty.name}": ${changes.join(", ") || "no change"}`,
    });

    const { _count, ...rest } = specialty;
    return res.status(200).json({ success: true, specialty: rest, doctorsUpdated: rest.name !== current.name ? _count.doctors : 0 });
  } catch (err) {
    if (err.code === "P2002") return res.status(409).json(duplicateResponse(data.name));
    console.error("updateSpecialty error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// DELETE /api/admin/specialties/:id — super-admin only, and only when no doctor
// account (in any clinic) still has it.
export const deleteSpecialty = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ success: false, message: "Invalid speciality id" });

  try {
    const specialty = await prisma.specialty.findUnique({
      where:  { id },
      select: { ...SELECT, _count: { select: { doctors: true } } },
    });
    if (!specialty) return res.status(404).json({ success: false, message: "Speciality not found" });

    const inUse = specialty._count.doctors;
    if (inUse > 0) {
      return res.status(409).json({
        success: false,
        message: `"${specialty.name}" is still used by ${inUse} doctor account${inUse === 1 ? "" : "s"}. Move them to another speciality first.`,
        doctorCount: inUse,
      });
    }

    await prisma.specialty.delete({ where: { id } });
    await recordAudit({
      ...adminActor(req),
      action:     "SPECIALTY_DELETED",
      targetType: "Specialty",
      targetId:   id,
      details:    `Deleted the speciality "${specialty.name}"`,
    });
    return res.status(200).json({ success: true, message: `Deleted "${specialty.name}"` });
  } catch (err) {
    // A doctor picked it between the check and the delete.
    if (err.code === "P2003") {
      return res.status(409).json({ success: false, message: "This speciality is in use and cannot be deleted" });
    }
    console.error("deleteSpecialty error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
