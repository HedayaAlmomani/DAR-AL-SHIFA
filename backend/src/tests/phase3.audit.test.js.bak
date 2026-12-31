import { getDefaultClinicId } from "./test-setup.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const { default: request } = await import("supertest");
const { default: app }     = await import("../app.js");
const { default: prisma }  = await import("../lib/prisma.js");

const SUF = Date.now();
const futureDate = (n) => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const sign = (id, role, email) => jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: "1d" });

let admin, adminToken, doctor, patient, patientToken;

beforeAll(async () => {
  const hashed = await bcrypt.hash("Test@1234", 10);
  admin = await prisma.admin.create({ data: { email: `audit_admin_${SUF}@x.com`, password: hashed, firstName: "Audit", lastName: "Admin" } });
  doctor = await prisma.doctor.create({ data: { firstName: "Audit", lastName: "Doctor", email: `audit_doc_${SUF}@x.com`, password: hashed, phone: "0770000003", specialisation: "Cardiology", status: "PENDING" } });
  patient = await prisma.patient.create({ data: { firstName: "Audit", lastName: "Patient", email: `audit_pat_${SUF}@x.com`, password: hashed, phone: "0770000004" } });
  adminToken   = sign(admin.id, "admin", admin.email);
  patientToken = sign(patient.id, "patient", patient.email);
});

afterAll(async () => {
  await prisma.notification.deleteMany({ where: { OR: [{ userType: "DOCTOR", userId: doctor.id }, { userType: "PATIENT", userId: patient.id }] } });
  await prisma.payment.deleteMany({ where: { patientId: patient.id } });
  await prisma.appointment.deleteMany({ where: { OR: [{ patientId: patient.id }, { doctorId: doctor.id }] } });
  await prisma.auditLog.deleteMany({ where: { OR: [{ actorId: admin.id, actorType: "ADMIN" }, { actorId: patient.id, actorType: "PATIENT" }, { targetId: doctor.id }] } });
  await prisma.doctor.delete({ where: { id: doctor.id } });
  await prisma.patient.delete({ where: { id: patient.id } });
  await prisma.admin.delete({ where: { id: admin.id } });
  await prisma.$disconnect();
});

describe("audit trail for sensitive actions", () => {
  it("records WHO/WHAT/WHEN when an admin approves a doctor", async () => {
    const r = await request(app).patch(`/api/admin/doctors/${doctor.id}/status`)
      .set("Authorization", `Bearer ${adminToken}`).send({ status: "APPROVED" });
    expect(r.status).toBe(200);

    const log = await prisma.auditLog.findFirst({ where: { action: "DOCTOR_APPROVED", targetId: doctor.id } });
    expect(log).toBeTruthy();
    expect(log.actorType).toBe("ADMIN");
    expect(log.actorId).toBe(admin.id);
    expect(log.targetType).toBe("Doctor");
    expect(log.createdAt).toBeInstanceOf(Date);
  });

  it("records a doctor rejection", async () => {
    const r = await request(app).patch(`/api/admin/doctors/${doctor.id}/status`)
      .set("Authorization", `Bearer ${adminToken}`).send({ status: "REJECTED" });
    expect(r.status).toBe(200);
    const log = await prisma.auditLog.findFirst({ where: { action: "DOCTOR_REJECTED", targetId: doctor.id } });
    expect(log).toBeTruthy();
  });

  it("records an admin suspending a patient", async () => {
    const hashed = await bcrypt.hash("Test@1234", 10);
    const victim = await prisma.patient.create({ data: { firstName: "Susp", lastName: "Target", email: `audit_susp_${SUF}@x.com`, password: hashed, phone: "0770000005" } });
    const r = await request(app).patch(`/api/admin/patients/${victim.id}/suspend`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(r.status).toBe(200);
    const log = await prisma.auditLog.findFirst({ where: { action: "PATIENT_SUSPENDED", targetId: victim.id } });
    expect(log).toBeTruthy();
    expect(log.actorType).toBe("ADMIN");
    await prisma.auditLog.deleteMany({ where: { targetId: victim.id } });
    await prisma.patient.delete({ where: { id: victim.id } });
  });

  it("records a refund with the patient as the actor", async () => {
    const appt = await prisma.appointment.create({ data: { patientId: patient.id, doctorId: doctor.id, date: new Date(`${futureDate(12)}T00:00:00.000Z`), time: "09:00 AM", status: "CONFIRMED" } });
    const pay = await prisma.payment.create({ data: { appointmentId: appt.id, patientId: patient.id, amount: 1000, serviceFee: 500, total: 1500, cardName: "T", cardLast4: "1111", status: "SUCCESS" } });
    const r = await request(app).delete(`/api/payments/${pay.id}/refund`).set("Authorization", `Bearer ${patientToken}`);
    expect(r.status).toBe(200);
    const log = await prisma.auditLog.findFirst({ where: { action: "PAYMENT_REFUNDED", targetId: pay.id } });
    expect(log).toBeTruthy();
    expect(log.actorType).toBe("PATIENT");
    expect(log.actorId).toBe(patient.id);
  });

  it("exposes the audit trail to admins and keeps the legacy log endpoint working", async () => {
    const res = await request(app).get("/api/admin/audit-logs").set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.logs)).toBe(true);
    expect(res.body.logs.some((l) => l.action === "DOCTOR_APPROVED")).toBe(true);

    const legacy = await request(app).get("/api/admin/patients/logs").set("Authorization", `Bearer ${adminToken}`);
    expect(legacy.status).toBe(200);
    expect(Array.isArray(legacy.body.logs)).toBe(true);
  });

  it("rejects audit-log access from non-admins", async () => {
    const res = await request(app).get("/api/admin/audit-logs").set("Authorization", `Bearer ${patientToken}`);
    expect(res.status).toBe(403);
  });
});
