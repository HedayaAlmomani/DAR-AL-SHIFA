import { getDefaultClinicId } from "./test-setup.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const { default: request } = await import("supertest");
const { default: app }     = await import("../app.js");
const { default: prisma }  = await import("../lib/prisma.js");

const SUF = Date.now();
const PW = "password123";
const sign = (id, role, email) => jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: "1d" });

let doctor, admin, adminToken;
const createdPatientIds = [];

beforeAll(async () => {
  const hashed = await bcrypt.hash(PW, 10);
  doctor = await prisma.doctor.create({ data: { firstName: "Del", lastName: "Doc", email: `del_doc_${SUF}@x.com`, password: hashed, phone: "0770000010", specialisation: "Cardiology", status: "APPROVED", profileStatus: "APPROVED", consultationFee: 1000 } });
  admin  = await prisma.admin.create({ data: { email: `del_admin_${SUF}@x.com`, password: hashed, firstName: "Del", lastName: "Admin" } });
  adminToken = sign(admin.id, "admin", admin.email);
});

afterAll(async () => {
  await prisma.payment.deleteMany({ where: { patientId: { in: createdPatientIds } } });
  await prisma.appointment.deleteMany({ where: { OR: [{ patientId: { in: createdPatientIds } }, { doctorId: doctor.id }] } });
  await prisma.auditLog.deleteMany({ where: { OR: [{ targetType: "Patient", targetId: { in: createdPatientIds } }, { actorId: { in: createdPatientIds } }] } });
  await prisma.patient.deleteMany({ where: { id: { in: createdPatientIds } } });
  await prisma.doctor.delete({ where: { id: doctor.id } });
  await prisma.admin.delete({ where: { id: admin.id } });
  await prisma.$disconnect();
});

// Register + login a fresh patient, returning { id, token, email }.
const newPatient = async (tag) => {
  const email = `del_pat_${tag}_${SUF}@x.com`;
  await request(app).post("/api/auth/register").send({ firstName: "Del", lastName: "Patient", email, password: PW, phone: "0771111111" });
  const login = await request(app).post("/api/auth/login").send({ email, password: PW });
  const p = await prisma.patient.findUnique({ where: { email } });
  createdPatientIds.push(p.id);
  return { id: p.id, token: login.body.token, email };
};

let seedDay = 1;
const seedRecords = async (patientId) => {
  // Distinct slot per call so the active-slot unique index is never violated.
  const date = new Date(`2026-06-${String(seedDay++).padStart(2, "0")}T00:00:00.000Z`);
  const appt = await prisma.appointment.create({ data: { patientId, doctorId: doctor.id, date, time: "09:00 AM", status: "COMPLETED" } });
  const pay = await prisma.payment.create({ data: { appointmentId: appt.id, patientId, amount: 1000, serviceFee: 500, total: 1500, cardName: "T", cardLast4: "1111", status: "SUCCESS" } });
  return { appt, pay };
};

describe("account deletion anonymizes but retains records", () => {
  it("self-deletion scrubs personal data yet keeps appointments and payments", async () => {
    const pat = await newPatient("self");
    const { appt, pay } = await seedRecords(pat.id);

    const res = await request(app).delete("/api/patient/account").set("Authorization", `Bearer ${pat.token}`);
    expect(res.status).toBe(200);

    const row = await prisma.patient.findUnique({ where: { id: pat.id } });
    expect(row).toBeTruthy();                       // row retained
    expect(row.firstName).toBe("Deleted");          // PII scrubbed
    expect(row.email).not.toBe(pat.email);
    expect(row.status).toBe("DELETED");
    expect(row.deletedAt).toBeInstanceOf(Date);

    // Medical / financial records retained.
    expect(await prisma.appointment.findUnique({ where: { id: appt.id } })).toBeTruthy();
    expect(await prisma.payment.findUnique({ where: { id: pay.id } })).toBeTruthy();

    // An audit entry records the self-deletion.
    const log = await prisma.auditLog.findFirst({ where: { action: "PATIENT_SELF_DELETED", targetId: pat.id } });
    expect(log).toBeTruthy();
  });

  it("rejects the old token and prevents re-login after deletion", async () => {
    const pat = await newPatient("login");
    await request(app).delete("/api/patient/account").set("Authorization", `Bearer ${pat.token}`);

    const reuse = await request(app).get("/api/patient/profile").set("Authorization", `Bearer ${pat.token}`);
    expect(reuse.status).toBe(401);

    const relogin = await request(app).post("/api/auth/login").send({ email: pat.email, password: PW });
    expect(relogin.status).toBe(401);
  });

  it("admin deletion also anonymizes and retains records", async () => {
    const pat = await newPatient("admin");
    const { appt } = await seedRecords(pat.id);

    const res = await request(app).delete(`/api/admin/patients/${pat.id}`).set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);

    const row = await prisma.patient.findUnique({ where: { id: pat.id } });
    expect(row.status).toBe("DELETED");
    expect(row.firstName).toBe("Deleted");
    expect(await prisma.appointment.findUnique({ where: { id: appt.id } })).toBeTruthy();

    const log = await prisma.auditLog.findFirst({ where: { action: "PATIENT_DELETED", targetId: pat.id } });
    expect(log).toBeTruthy();
    expect(log.actorType).toBe("ADMIN");
  });
});
