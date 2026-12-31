import { getDefaultClinicId } from "./test-setup.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const { default: request } = await import("supertest");
const { default: app }     = await import("../app.js");
const { default: prisma }  = await import("../lib/prisma.js");

const SUF = Date.now();
const sign = (id, role, email) => jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: "1d" });

let doctor, patient, admin, adminToken;

beforeAll(async () => {
  const hashed = await bcrypt.hash("Test@1234", 10);
  doctor = await prisma.doctor.create({
    data: {
      clinicId,
      firstName: "Gone", lastName: "Doctor", email: `del_doc2_${SUF}@x.com`,
      password: hashed, phone: "0770000041", specialisation: "Cardiology",
      status: "APPROVED", profileStatus: "APPROVED", consultationFee: 1000,
    },
  });
  await prisma.availability.createMany({
    data: ["MONDAY","TUESDAY"].map((day) => ({ doctorId: doctor.id, day, startTime: "09:00", endTime: "17:00", isActive: true })),
  });
  patient = await prisma.patient.create({
    data: { firstName: "Keep", lastName: "Patient", email: `del_doc2_pat_${SUF}@x.com`, password: hashed, phone: "0770000042" },
  });
  admin = await prisma.admin.create({
    data: { email: `del_doc2_admin_${SUF}@x.com`, password: hashed, firstName: "Del", lastName: "Admin" },
  });
  adminToken = sign(admin.id, "admin", admin.email);
});

afterAll(async () => {
  await prisma.auditLog.deleteMany({ where: { targetType: "Doctor", targetId: doctor.id } });
  await prisma.payment.deleteMany({ where: { patientId: patient.id } });
  await prisma.appointment.deleteMany({ where: { OR: [{ doctorId: doctor.id }, { patientId: patient.id }] } });
  await prisma.availability.deleteMany({ where: { doctorId: doctor.id } });
  await prisma.doctor.delete({ where: { id: doctor.id } });
  await prisma.patient.delete({ where: { id: patient.id } });
  await prisma.admin.delete({ where: { id: admin.id } });
  await prisma.$disconnect();
});

describe("admin doctor deletion anonymizes and retains records", () => {
  it("scrubs the doctor's PII but keeps their appointment records", async () => {
    // A completed appointment + payment that must be retained.
    const appt = await prisma.appointment.create({
      data: { patientId: patient.id, doctorId: doctor.id, date: new Date("2026-07-01T00:00:00.000Z"), time: "09:00 AM", status: "COMPLETED" },
    });
    const pay = await prisma.payment.create({
      data: { appointmentId: appt.id, patientId: patient.id, amount: 1000, serviceFee: 500, total: 1500, cardName: "T", cardLast4: "1111", status: "SUCCESS" },
    });

    const res = await request(app)
      .delete(`/api/admin/doctors/${doctor.id}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(res.status).toBe(200);

    const row = await prisma.doctor.findUnique({ where: { id: doctor.id } });
    expect(row).toBeTruthy();                  // row retained
    expect(row.firstName).toBe("Deleted");     // PII scrubbed
    expect(row.email).not.toBe(`del_doc2_${SUF}@x.com`);
    expect(row.status).toBe("SUSPENDED");      // cannot log in
    expect(row.profileStatus).toBe("REJECTED"); // hidden from public
    expect(row.deletedAt).toBeInstanceOf(Date);

    // Availability removed; appointment + payment retained.
    expect(await prisma.availability.count({ where: { doctorId: doctor.id } })).toBe(0);
    expect(await prisma.appointment.findUnique({ where: { id: appt.id } })).toBeTruthy();
    expect(await prisma.payment.findUnique({ where: { id: pay.id } })).toBeTruthy();

    // Audit trail recorded by the admin.
    const log = await prisma.auditLog.findFirst({ where: { action: "DOCTOR_DELETED", targetId: doctor.id } });
    expect(log).toBeTruthy();
    expect(log.actorType).toBe("ADMIN");
  });

  it("removes the deleted doctor from the public approved list", async () => {
    const res = await request(app).get("/api/doctors");
    expect(res.status).toBe(200);
    expect(res.body.doctors.some((d) => d.id === doctor.id)).toBe(false);
  });
});
