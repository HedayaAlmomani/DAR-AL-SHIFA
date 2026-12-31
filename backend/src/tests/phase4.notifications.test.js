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

let doctor, patient, doctorToken, patientToken;

beforeAll(async () => {
  const hashed = await bcrypt.hash("Test@1234", 10);
  doctor = await prisma.doctor.create({
    data: {
      clinicId,
      firstName: "P4", lastName: "Doctor", email: `p4_doc_${SUF}@x.com`,
      password: hashed, phone: "0770000031", specialisation: "Cardiology",
      status: "APPROVED", profileStatus: "APPROVED", consultationFee: 1000,
    },
  });
  await prisma.availability.createMany({
    data: ["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY","SUNDAY"].map((day) => ({
      doctorId: doctor.id, day, startTime: "09:00", endTime: "17:00", isActive: true,
    })),
  });
  patient = await prisma.patient.create({
    data: { firstName: "P4", lastName: "Patient", email: `p4_pat_${SUF}@x.com`, password: hashed, phone: "0770000032" },
  });
  doctorToken  = sign(doctor.id, "doctor", doctor.email);
  patientToken = sign(patient.id, "patient", patient.email);
});

afterAll(async () => {
  await prisma.notification.deleteMany({ where: { OR: [
    { userType: "PATIENT", userId: patient.id },
    { userType: "DOCTOR", userId: doctor.id },
  ] } });
  await prisma.appointment.deleteMany({ where: { OR: [{ patientId: patient.id }, { doctorId: doctor.id }] } });
  await prisma.availability.deleteMany({ where: { doctorId: doctor.id } });
  await prisma.doctor.delete({ where: { id: doctor.id } });
  await prisma.patient.delete({ where: { id: patient.id } });
  await prisma.$disconnect();
});

describe("notification pagination", () => {
  beforeAll(async () => {
    // Seed 25 notifications (5 unread) for the patient.
    await prisma.notification.createMany({
      data: Array.from({ length: 25 }, (_, i) => ({
        userType: "PATIENT",
        userId:   patient.id,
        type:     "TEST",
        title:    `N${i}`,
        message:  `msg ${i}`,
        isRead:   i >= 5, // first 5 unread
      })),
    });
  });

  it("returns a page of results with pagination metadata", async () => {
    const res = await request(app)
      .get("/api/notifications?page=1&limit=10")
      .set("Authorization", `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(res.body.notifications).toHaveLength(10);
    expect(res.body.pagination.total).toBe(25);
    expect(res.body.pagination.page).toBe(1);
    expect(res.body.pagination.limit).toBe(10);
    expect(res.body.pagination.hasMore).toBe(true);
    expect(res.body.unreadCount).toBe(5);
  });

  it("returns the last page with hasMore false", async () => {
    const res = await request(app)
      .get("/api/notifications?page=3&limit=10")
      .set("Authorization", `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(res.body.notifications).toHaveLength(5);
    expect(res.body.pagination.hasMore).toBe(false);
  });

  it("caps the limit at 50", async () => {
    const res = await request(app)
      .get("/api/notifications?limit=9999")
      .set("Authorization", `Bearer ${patientToken}`);
    expect(res.body.pagination.limit).toBe(50);
  });
});

describe("reschedule notifies both parties", () => {
  it("creates an APPOINTMENT_RESCHEDULED notification for patient AND doctor", async () => {
    const appt = await prisma.appointment.create({
      data: { patientId: patient.id, doctorId: doctor.id, date: new Date(`${futureDate(8)}T00:00:00.000Z`), time: "01:00 PM", status: "PENDING" },
    });

    const r = await request(app)
      .patch(`/api/appointments/${appt.id}/reschedule`)
      .set("Authorization", `Bearer ${patientToken}`)
      .send({ date: futureDate(9), time: "02:00 PM" });
    expect(r.status).toBe(200);

    const docNotifs = await prisma.notification.findMany({ where: { userType: "DOCTOR", userId: doctor.id, type: "APPOINTMENT_RESCHEDULED" } });
    const patNotifs = await prisma.notification.findMany({ where: { userType: "PATIENT", userId: patient.id, type: "APPOINTMENT_RESCHEDULED" } });
    expect(docNotifs.length).toBeGreaterThan(0);
    expect(patNotifs.length).toBeGreaterThan(0);
  });
});
