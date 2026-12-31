// Patients are global accounts, so the admin patient list must be tenant-scoped:
// a clinic admin sees only patients with records in their own clinic, while a
// platform super-admin sees everyone.
import request from "supertest";
import bcrypt  from "bcryptjs";
import jwt     from "jsonwebtoken";
import app     from "../app.js";
import prisma  from "../lib/prisma.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import { subscribeClinics } from "./test-setup.js";

const SUFFIX = `${Date.now()}`;
const sign = (id, email, role) => jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: "1h" });

const ids = { clinics: [], doctors: [], patients: [], admins: [] };
let patientA;
let patientB;
let adminToken;
let superToken;

const makeClinicWithPatient = async (tag, hashed) => {
  const clinic = await prisma.clinic.create({ data: { name: `Isolation ${tag}`, slug: `iso-${tag}-${SUFFIX}`, city: "Amman" } });
  await subscribeClinics(clinic.id);
  const doctor = await prisma.doctor.create({
    data: {
      clinicId: clinic.id, firstName: "Iso", lastName: tag, email: `iso_doc_${tag}_${SUFFIX}@gmail.com`,
      password: hashed, phone: "0770000000", specialisation: "General Practice", status: "APPROVED", profileStatus: "APPROVED",
    },
  });
  const patient = await prisma.patient.create({
    data: { firstName: "Iso", lastName: `Patient${tag}`, email: `iso_pat_${tag}_${SUFFIX}@gmail.com`, password: hashed, phone: "0770000001" },
  });
  await prisma.appointment.create({
    data: { clinicId: clinic.id, doctorId: doctor.id, patientId: patient.id, date: new Date("2030-01-07T00:00:00.000Z"), time: "10:00 AM" },
  });
  ids.clinics.push(clinic.id);
  ids.doctors.push(doctor.id);
  ids.patients.push(patient.id);
  return { clinic, patient };
};

beforeAll(async () => {
  const hashed = await bcrypt.hash("Test@1234", 10);
  const a = await makeClinicWithPatient("A", hashed);
  const b = await makeClinicWithPatient("B", hashed);
  patientA = a.patient;
  patientB = b.patient;

  const admin = await prisma.admin.create({
    data: { clinicId: a.clinic.id, email: `iso_admin_${SUFFIX}@gmail.com`, password: hashed, firstName: "Iso", lastName: "Admin" },
  });
  const superAdmin = await prisma.admin.create({
    data: { isSuperAdmin: true, email: `iso_super_${SUFFIX}@gmail.com`, password: hashed, firstName: "Iso", lastName: "Super" },
  });
  ids.admins.push(admin.id, superAdmin.id);
  adminToken = sign(admin.id, admin.email, "admin");
  superToken = sign(superAdmin.id, superAdmin.email, "admin");
});

afterAll(async () => {
  await prisma.appointment.deleteMany({ where: { clinicId: { in: ids.clinics } } });
  await prisma.admin.deleteMany({ where: { id: { in: ids.admins } } });
  await prisma.doctor.deleteMany({ where: { id: { in: ids.doctors } } });
  await prisma.patient.deleteMany({ where: { id: { in: ids.patients } } });
  await prisma.clinic.deleteMany({ where: { id: { in: ids.clinics } } });
  await prisma.$disconnect();
});

describe("GET /api/admin/patients tenant isolation", () => {
  it("shows a clinic admin only patients with records in their clinic", async () => {
    const res = await request(app).get("/api/admin/patients").set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    const listed = res.body.patients.map((p) => p.id);
    expect(listed).toContain(patientA.id);
    expect(listed).not.toContain(patientB.id);
  });

  it("applies the same scope when searching", async () => {
    const res = await request(app).get("/api/admin/patients?search=Iso").set("Authorization", `Bearer ${adminToken}`);
    const listed = res.body.patients.map((p) => p.id);
    expect(listed).toContain(patientA.id);
    expect(listed).not.toContain(patientB.id);
  });

  it("shows a super-admin patients from every clinic", async () => {
    const res = await request(app).get("/api/admin/patients").set("Authorization", `Bearer ${superToken}`);
    const listed = res.body.patients.map((p) => p.id);
    expect(listed).toEqual(expect.arrayContaining([patientA.id, patientB.id]));
  });
});
