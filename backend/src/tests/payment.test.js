// Payments are made face-to-face at the clinic. The doctor records the visit outcome:
// Completed (patient attended and paid: the payment is recorded) or No-Show (patient absent).
import { getDefaultClinicId } from "./test-setup.js";
import request from "supertest";
import bcrypt  from "bcryptjs";
import jwt     from "jsonwebtoken";
import app     from "../app.js";
import prisma  from "../lib/prisma.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";

const SUFFIX        = `${Date.now()}`;
const DOCTOR_EMAIL  = `clinicpay_doctor_${SUFFIX}@gmail.com`;
const PATIENT_EMAIL = `clinicpay_patient_${SUFFIX}@gmail.com`;
const ADMIN_EMAIL   = `clinicpay_admin_${SUFFIX}@gmail.com`;
const FEE           = 2500;

let clinicId;
let doctorId;
let patientId;
let adminId;
let doctorToken;
let patientToken;
let adminToken;

const sign = (id, email, role) => jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: "1h" });
const dayOffset = (n) => {
  // Appointments are stored as UTC midnight of the booked local day.
  const d = new Date();
  d.setDate(d.getDate() + n);
  return new Date(`${d.toLocaleDateString("en-CA")}T00:00:00.000Z`);
};
const createAppointment = (status, offsetDays, time = "10:00 AM") =>
  prisma.appointment.create({
    data: { clinicId, patientId, doctorId, date: dayOffset(offsetDays), time, status, reason: "Checkup" },
  });

beforeAll(async () => {
  clinicId = await getDefaultClinicId();
  const hashed = await bcrypt.hash("Test@1234", 10);

  const doctor = await prisma.doctor.create({
    data: {
      clinicId,
      firstName: "Clinic", lastName: "Doctor", email: DOCTOR_EMAIL, password: hashed,
      phone: "0771234567", specialisation: "General Practice", status: "APPROVED", profileStatus: "APPROVED",
      consultationFee: FEE,
    },
  });
  doctorId    = doctor.id;
  doctorToken = sign(doctor.id, DOCTOR_EMAIL, "doctor");

  const patient = await prisma.patient.create({
    data: { firstName: "Clinic", lastName: "Patient", email: PATIENT_EMAIL, password: hashed, phone: "0771234568" },
  });
  patientId    = patient.id;
  patientToken = sign(patient.id, PATIENT_EMAIL, "patient");

  const admin = await prisma.admin.create({
    data: { clinicId, email: ADMIN_EMAIL, password: hashed, firstName: "Clinic", lastName: "Admin" },
  });
  adminId    = admin.id;
  adminToken = sign(admin.id, ADMIN_EMAIL, "admin");
});

afterAll(async () => {
  await prisma.notification.deleteMany({ where: { userType: "PATIENT", userId: patientId } });
  await prisma.payment.deleteMany({ where: { patientId } });
  await prisma.appointment.deleteMany({ where: { patientId } });
  await prisma.doctor.deleteMany({ where: { email: DOCTOR_EMAIL } });
  await prisma.patient.deleteMany({ where: { email: PATIENT_EMAIL } });
  await prisma.admin.deleteMany({ where: { id: adminId } });
  await prisma.$disconnect();
});

describe("Online payment is removed", () => {
  it("POST /api/payments no longer exists", async () => {
    const res = await request(app)
      .post("/api/payments")
      .set("Authorization", `Bearer ${patientToken}`)
      .send({ appointmentId: 1, cardName: "X", cardNumber: "4111111111111111", expiry: "12/30", cvv: "123" });
    expect(res.status).toBe(404);
  });

  it("lists a confirmed visit as due at the clinic, without a service fee", async () => {
    const appt = await createAppointment("CONFIRMED", 3);
    const res = await request(app)
      .get("/api/appointments/outstanding")
      .set("Authorization", `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(res.body.payAtClinic).toBe(true);
    const row = res.body.unpaidAppointments.find((a) => a.id === appt.id);
    expect(row.totalAmount).toBe(FEE);
    expect(row.payAtClinic).toBe(true);
  });
});

describe("PATCH /api/doctor/appointments/:id/complete records the clinic payment", () => {
  it("rejects an unknown payment method", async () => {
    const appt = await createAppointment("CONFIRMED", 0, "09:00 AM");
    const res = await request(app)
      .patch(`/api/doctor/appointments/${appt.id}/complete`)
      .set("Authorization", `Bearer ${doctorToken}`)
      .send({ paymentMethod: "BITCOIN" });
    expect(res.status).toBe(400);
  });

  it("completes the visit and records the payment", async () => {
    const appt = await createAppointment("CONFIRMED", 0, "11:00 AM");
    const res = await request(app)
      .patch(`/api/doctor/appointments/${appt.id}/complete`)
      .set("Authorization", `Bearer ${doctorToken}`)
      .send({ paymentMethod: "CARD" });
    expect(res.status).toBe(200);
    expect(res.body.appointment.status).toBe("COMPLETED");
    expect(res.body.payment).toEqual({ amount: FEE, method: "CARD" });

    const payment = await prisma.payment.findUnique({ where: { appointmentId: appt.id } });
    expect(payment.total).toBe(FEE);
    expect(payment.serviceFee).toBe(0);

    // Patient history: payment by appointment and in the payment list.
    const one = await request(app)
      .get(`/api/payments/appointment/${appt.id}`)
      .set("Authorization", `Bearer ${patientToken}`);
    expect(one.status).toBe(200);

    const mine = await request(app).get("/api/payments/my").set("Authorization", `Bearer ${patientToken}`);
    const row = mine.body.payments.find((p) => p.appointmentId === appt.id);
    expect(row.method).toBe("CARD");
    expect(row.cardLast4).toBeNull();

    // A clinic payment cannot be refunded online.
    const refund = await request(app)
      .delete(`/api/payments/${payment.id}/refund`)
      .set("Authorization", `Bearer ${patientToken}`);
    expect(refund.status).toBe(400);

    // Doctor earnings include the completed visit.
    const earnings = await request(app).get("/api/doctor/earnings").set("Authorization", `Bearer ${doctorToken}`);
    const earned = earnings.body.data.find((e) => e.appointmentId === appt.id);
    expect(earned.amount).toBe(FEE);
    expect(earned.method).toBe("CARD");

    // The patient's appointment history shows the payment.
    const history = await request(app).get("/api/appointments/my").set("Authorization", `Bearer ${patientToken}`);
    const visit = history.body.appointments.find((a) => a.id === appt.id);
    expect(visit.payment.method).toBe("CARD");
    expect(visit.noShow).toBe(false);
  });

  it("defaults to cash", async () => {
    const appt = await createAppointment("CONFIRMED", 0, "12:00 PM");
    const res = await request(app)
      .patch(`/api/doctor/appointments/${appt.id}/complete`)
      .set("Authorization", `Bearer ${doctorToken}`);
    expect(res.status).toBe(200);
    expect(res.body.payment.method).toBe("CASH");
  });
});

describe("PATCH /api/doctor/appointments/:id/no-show", () => {
  it("cannot mark a future appointment", async () => {
    const appt = await createAppointment("CONFIRMED", 5);
    const res = await request(app)
      .patch(`/api/doctor/appointments/${appt.id}/no-show`)
      .set("Authorization", `Bearer ${doctorToken}`);
    expect(res.status).toBe(400);
  });

  it("cannot mark a pending appointment", async () => {
    const appt = await createAppointment("PENDING", -1);
    const res = await request(app)
      .patch(`/api/doctor/appointments/${appt.id}/no-show`)
      .set("Authorization", `Bearer ${doctorToken}`);
    expect(res.status).toBe(400);
  });

  it("returns 404 for another doctor's or unknown appointment", async () => {
    const res = await request(app)
      .patch("/api/doctor/appointments/99999999/no-show")
      .set("Authorization", `Bearer ${doctorToken}`);
    expect(res.status).toBe(404);
  });

  it("marks no-shows and tracks repeat no-show patients", async () => {
    const first  = await createAppointment("CONFIRMED", -2, "09:00 AM");
    const second = await createAppointment("CONFIRMED", 0, "02:00 PM");

    const r1 = await request(app)
      .patch(`/api/doctor/appointments/${first.id}/no-show`)
      .set("Authorization", `Bearer ${doctorToken}`);
    expect(r1.status).toBe(200);
    expect(r1.body.appointment.status).toBe("MISSED");
    expect(r1.body.noShowCount).toBe(1);
    expect(r1.body.repeatNoShow).toBe(false);

    const r2 = await request(app)
      .patch(`/api/doctor/appointments/${second.id}/no-show`)
      .set("Authorization", `Bearer ${doctorToken}`);
    expect(r2.body.noShowCount).toBe(2);
    expect(r2.body.repeatNoShow).toBe(true);

    // A no-show can't be completed afterwards.
    const done = await request(app)
      .patch(`/api/doctor/appointments/${second.id}/complete`)
      .set("Authorization", `Bearer ${doctorToken}`);
    expect(done.status).toBe(400);

    // The patient was notified.
    const note = await prisma.notification.findFirst({
      where: { userType: "PATIENT", userId: patientId, type: "APPOINTMENT_NO_SHOW" },
    });
    expect(note).not.toBeNull();

    // Doctor: appointment list flags the patient.
    const list = await request(app).get("/api/doctor/appointments").set("Authorization", `Bearer ${doctorToken}`);
    const row = list.body.appointments.find((a) => a.id === first.id);
    expect(row.patientId).toBe(patientId);
    expect(row.noShowCount).toBe(2);
    expect(row.repeatNoShow).toBe(true);

    // Doctor: patient notes include the no-show count.
    const notes = await request(app)
      .get(`/api/doctor/patients/${patientId}/notes`)
      .set("Authorization", `Bearer ${doctorToken}`);
    expect(notes.body.noShowCount).toBe(2);

    // Patient: profile and appointment history.
    const profile = await request(app).get("/api/patient/profile").set("Authorization", `Bearer ${patientToken}`);
    expect(profile.body.patient.noShowCount).toBe(2);
    expect(profile.body.patient.repeatNoShow).toBe(true);
    expect(profile.body.patient.noShows).toHaveLength(2);
    expect(profile.body.patient.noShows[0].doctorName).toBe("Dr. Clinic Doctor");

    const history = await request(app).get("/api/appointments/my").set("Authorization", `Bearer ${patientToken}`);
    expect(history.body.appointments.find((a) => a.id === first.id).noShow).toBe(true);

    // Admin: patient list and the no-show report.
    const patients = await request(app).get("/api/admin/patients").set("Authorization", `Bearer ${adminToken}`);
    const p = patients.body.patients.find((x) => x.id === patientId);
    expect(p.noShowCount).toBe(2);
    expect(p.repeatNoShow).toBe(true);

    const report = await request(app).get("/api/admin/no-shows").set("Authorization", `Bearer ${adminToken}`);
    expect(report.status).toBe(200);
    const summary = report.body.patients.find((x) => x.patientId === patientId);
    expect(summary.noShowCount).toBe(2);
    expect(summary.repeatNoShow).toBe(true);
    expect(report.body.records.filter((r) => r.patientId === patientId)).toHaveLength(2);
  });

  it("requires a doctor token", async () => {
    const res = await request(app)
      .patch("/api/doctor/appointments/1/no-show")
      .set("Authorization", `Bearer ${patientToken}`);
    expect([401, 403]).toContain(res.status);
  });
});
