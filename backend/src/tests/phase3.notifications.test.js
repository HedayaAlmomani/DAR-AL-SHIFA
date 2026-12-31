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

let doctor, patient, admin, doctorToken, patientToken, adminToken;

beforeAll(async () => {
  const hashed = await bcrypt.hash("Test@1234", 10);
  doctor = await prisma.doctor.create({
    data: {
      clinicId,
      firstName: "Notif", lastName: "Doctor", email: `notif_doc_${SUF}@x.com`,
      password: hashed, phone: "0770000001", specialisation: "Cardiology",
      status: "APPROVED", profileStatus: "APPROVED", consultationFee: 1000,
    },
  });
  await prisma.availability.createMany({
    data: ["MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY","SUNDAY"].map((day) => ({
      doctorId: doctor.id, day, startTime: "09:00", endTime: "17:00", isActive: true,
    })),
  });
  patient = await prisma.patient.create({
    data: { firstName: "Notif", lastName: "Patient", email: `notif_pat_${SUF}@x.com`, password: hashed, phone: "0770000002" },
  });
  admin = await prisma.admin.create({
    data: { email: `notif_admin_${SUF}@x.com`, password: hashed, firstName: "Notif", lastName: "Admin" },
  });
  doctorToken  = sign(doctor.id, "doctor", doctor.email);
  patientToken = sign(patient.id, "patient", patient.email);
  adminToken   = sign(admin.id, "admin", admin.email);
});

afterAll(async () => {
  await prisma.notification.deleteMany({ where: { OR: [
    { userType: "DOCTOR", userId: doctor.id },
    { userType: "PATIENT", userId: patient.id },
  ] } });
  await prisma.auditLog.deleteMany({ where: { targetId: { in: [doctor.id, patient.id] } } });
  await prisma.payment.deleteMany({ where: { patientId: patient.id } });
  await prisma.appointment.deleteMany({ where: { OR: [{ patientId: patient.id }, { doctorId: doctor.id }] } });
  await prisma.availability.deleteMany({ where: { doctorId: doctor.id } });
  await prisma.doctor.delete({ where: { id: doctor.id } });
  await prisma.patient.delete({ where: { id: patient.id } });
  await prisma.admin.delete({ where: { id: admin.id } });
  await prisma.$disconnect();
});

const listNotifs = async (token) => {
  const res = await request(app).get("/api/notifications").set("Authorization", `Bearer ${token}`);
  expect(res.status).toBe(200);
  return res.body;
};
const makeAppt = (status, dayOffset, time) => prisma.appointment.create({
  data: { patientId: patient.id, doctorId: doctor.id, date: new Date(`${futureDate(dayOffset)}T00:00:00.000Z`), time, status },
});

describe("in-app notifications on key events", () => {
  it("notifies the patient when the doctor confirms their appointment", async () => {
    const appt = await makeAppt("PENDING", 5, "09:00 AM");
    const r = await request(app).patch(`/api/doctor/appointments/${appt.id}/status`)
      .set("Authorization", `Bearer ${doctorToken}`).send({ status: "CONFIRMED" });
    expect(r.status).toBe(200);
    const body = await listNotifs(patientToken);
    expect(body.notifications.some((n) => n.type === "APPOINTMENT_CONFIRMED")).toBe(true);
  });

  it("notifies the patient when the doctor rejects their appointment", async () => {
    const appt = await makeAppt("PENDING", 6, "10:00 AM");
    const r = await request(app).patch(`/api/doctor/appointments/${appt.id}/status`)
      .set("Authorization", `Bearer ${doctorToken}`).send({ status: "CANCELLED", rejectionReason: "Unavailable" });
    expect(r.status).toBe(200);
    const body = await listNotifs(patientToken);
    expect(body.notifications.some((n) => n.type === "APPOINTMENT_CANCELLED")).toBe(true);
  });

  it("notifies the doctor when the patient cancels", async () => {
    const appt = await makeAppt("PENDING", 7, "11:00 AM");
    const r = await request(app).patch(`/api/appointments/${appt.id}/cancel`)
      .set("Authorization", `Bearer ${patientToken}`);
    expect(r.status).toBe(200);
    const body = await listNotifs(doctorToken);
    expect(body.notifications.some((n) => n.type === "APPOINTMENT_CANCELLED")).toBe(true);
  });

  it("notifies the doctor when the patient reschedules", async () => {
    const appt = await makeAppt("PENDING", 8, "01:00 PM");
    const r = await request(app).patch(`/api/appointments/${appt.id}/reschedule`)
      .set("Authorization", `Bearer ${patientToken}`).send({ date: futureDate(9), time: "02:00 PM" });
    expect(r.status).toBe(200);
    const body = await listNotifs(doctorToken);
    expect(body.notifications.some((n) => n.type === "APPOINTMENT_RESCHEDULED")).toBe(true);
  });

  it("notifies the doctor when an admin approves them", async () => {
    const r = await request(app).patch(`/api/admin/doctors/${doctor.id}/status`)
      .set("Authorization", `Bearer ${adminToken}`).send({ status: "APPROVED" });
    expect(r.status).toBe(200);
    const body = await listNotifs(doctorToken);
    expect(body.notifications.some((n) => n.type === "DOCTOR_APPROVED")).toBe(true);
  });

  it("notifies the patient when a payment is refunded", async () => {
    const appt = await makeAppt("CONFIRMED", 10, "03:00 PM");
    const pay = await prisma.payment.create({
      data: { appointmentId: appt.id, patientId: patient.id, amount: 1000, serviceFee: 500, total: 1500, cardName: "T", cardLast4: "1111", status: "SUCCESS" },
    });
    const r = await request(app).delete(`/api/payments/${pay.id}/refund`)
      .set("Authorization", `Bearer ${patientToken}`);
    expect(r.status).toBe(200);
    const body = await listNotifs(patientToken);
    expect(body.notifications.some((n) => n.type === "PAYMENT_REFUNDED")).toBe(true);
  });

  it("marks notifications as read and clears the unread count", async () => {
    const before = await listNotifs(patientToken);
    expect(before.unreadCount).toBeGreaterThan(0);
    const r1 = await request(app).patch(`/api/notifications/${before.notifications[0].id}/read`)
      .set("Authorization", `Bearer ${patientToken}`);
    expect(r1.status).toBe(200);
    const r2 = await request(app).patch(`/api/notifications/read-all`)
      .set("Authorization", `Bearer ${patientToken}`);
    expect(r2.status).toBe(200);
    const after = await listNotifs(patientToken);
    expect(after.unreadCount).toBe(0);
  });

  it("never leaks notifications across users", async () => {
    const pat = await listNotifs(patientToken);
    expect(pat.notifications.every((n) => n.userType === "PATIENT" && n.userId === patient.id)).toBe(true);
    const doc = await listNotifs(doctorToken);
    expect(doc.notifications.every((n) => n.userType === "DOCTOR" && n.userId === doctor.id)).toBe(true);
  });
});
