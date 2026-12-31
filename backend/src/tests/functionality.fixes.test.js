import { getDefaultClinicId } from "./test-setup.js";
import { jest } from "@jest/globals";

jest.unstable_mockModule("../lib/email.js", () => ({
  sendEmail: jest.fn().mockResolvedValue(true),
  sendReminderEmail: jest.fn().mockResolvedValue(true),
}));

const { default: request } = await import("supertest");
const { default: app }     = await import("../app.js");
const { default: prisma }  = await import("../lib/prisma.js");

const S  = `${Date.now()}`;
const PW = "password123";
const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];

const emails = [];

function futureDate(daysAhead) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

async function createPatient(tag) {
  const email = `fn_${tag}_${S}@gmail.com`;
  emails.push(email);
  await request(app).post("/api/auth/register").send({
    firstName: "Fn", lastName: tag, email, password: PW, phone: "0770000000",
  });
  const token = (await request(app).post("/api/auth/login").send({ email, password: PW })).body.token;
  const row = await prisma.patient.findUnique({ where: { email } });
  return { email, token, id: row.id };
}

async function createListedDoctor(tag) {
  const email = `fn_doc_${tag}_${S}@gmail.com`;
  emails.push(email);
  await request(app).post("/api/auth/doctor/register").send({
    firstName: "Doc", lastName: tag, email, password: PW, phone: "0770000000", specialisation: "Cardiology",
  });
  const doc = await prisma.doctor.findUnique({ where: { email } });
  await prisma.doctor.update({
    where: { id: doc.id },
    data: { status: "APPROVED", profileStatus: "APPROVED", consultationFee: 1000, appointmentDuration: 30,
            bio: "b", qualifications: "q", experience: "5" },
  });
  await prisma.availability.deleteMany({ where: { doctorId: doc.id } });
  await prisma.availability.createMany({
    data: DAYS.map((day) => ({ doctorId: doc.id, day, startTime: "09:00", endTime: "17:00", isActive: true })),
  });
  const token = (await request(app).post("/api/auth/doctor/login").send({ email, password: PW })).body.token;
  return { email, token, id: doc.id };
}

afterAll(async () => {
  const docIds = (await prisma.doctor.findMany({ where: { email: { in: emails } }, select: { id: true } })).map((d) => d.id);
  await prisma.payment.deleteMany({ where: { appointment: { doctorId: { in: docIds } } } });
  await prisma.appointment.deleteMany({ where: { doctorId: { in: docIds } } });
  await prisma.availability.deleteMany({ where: { doctorId: { in: docIds } } });
  await prisma.doctor.deleteMany({ where: { email: { in: emails } } });
  await prisma.patient.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

function book(doctor, patient, date, time) {
  return request(app)
    .post("/api/appointments")
    .set("Authorization", `Bearer ${patient.token}`)
    .send({ doctorId: doctor.id, date, time });
}

describe("Double booking is impossible, even concurrently", () => {
  it("allows exactly one of many simultaneous bookings of the same slot", async () => {
    const doctor = await createListedDoctor("concurrent");
    const patient = await createPatient("concurrent");
    const date = futureDate(5);

    const results = await Promise.all(
      Array.from({ length: 8 }, () => book(doctor, patient, date, "09:00 AM"))
    );
    const ok = results.filter((r) => r.status === 201).length;
    expect(ok).toBe(1);
  });
});

describe("Appointments are validated on the server", () => {
  let doctor, patient;
  beforeAll(async () => {
    doctor = await createListedDoctor("validate");
    patient = await createPatient("validate");
  });

  it("accepts a valid slot inside availability", async () => {
    const res = await book(doctor, patient, futureDate(6), "09:30 AM");
    expect(res.status).toBe(201);
  });

  it("rejects a date in the past", async () => {
    const res = await book(doctor, patient, "2020-01-01", "09:00 AM");
    expect(res.status).toBe(400);
  });

  it("rejects a time outside the doctor's working hours", async () => {
    const res = await book(doctor, patient, futureDate(7), "03:00 AM");
    expect(res.status).toBe(400);
  });

  it("rejects a nonsense time string", async () => {
    const res = await book(doctor, patient, futureDate(7), "banana");
    expect(res.status).toBe(400);
  });
});

describe("Change password works for every role", () => {
  it("lets a patient change their password and invalidates the old session", async () => {
    const patient = await createPatient("chpw");
    const res = await request(app)
      .put("/api/patient/password")
      .set("Authorization", `Bearer ${patient.token}`)
      .send({ currentPassword: PW, newPassword: "Changed1234" });
    expect(res.status).toBe(200);

    const oldTokenUse = await request(app)
      .get("/api/patient/profile")
      .set("Authorization", `Bearer ${patient.token}`);
    expect(oldTokenUse.status).toBe(401);

    const relogin = await request(app).post("/api/auth/login").send({ email: patient.email, password: "Changed1234" });
    expect(relogin.status).toBe(200);
  });

  it("rejects a patient password change with the wrong current password", async () => {
    const patient = await createPatient("chpwbad");
    const res = await request(app)
      .put("/api/patient/password")
      .set("Authorization", `Bearer ${patient.token}`)
      .send({ currentPassword: "not-it", newPassword: "Changed1234" });
    expect(res.status).toBe(400);
  });

  it("lets a doctor change their password", async () => {
    const doctor = await createListedDoctor("chpwdoc");
    const res = await request(app)
      .put("/api/doctor/password")
      .set("Authorization", `Bearer ${doctor.token}`)
      .send({ currentPassword: PW, newPassword: "Changed1234" });
    expect(res.status).toBe(200);
    const relogin = await request(app).post("/api/auth/doctor/login").send({ email: doctor.email, password: "Changed1234" });
    expect(relogin.status).toBe(200);
  });

  it("lets an admin change their password", async () => {
    const login = await request(app).post("/api/admin/login").send({ email: "admin@dams.com", password: "Admin@1234" });
    const token = login.body.token;
    const res = await request(app)
      .put("/api/admin/password")
      .set("Authorization", `Bearer ${token}`)
      .send({ currentPassword: "Admin@1234", newPassword: "AdminNew@123" });
    expect(res.status).toBe(200);
    // restore for other suites
    const relog = await request(app).post("/api/admin/login").send({ email: "admin@dams.com", password: "AdminNew@123" });
    await request(app).put("/api/admin/password").set("Authorization", `Bearer ${relog.body.token}`)
      .send({ currentPassword: "AdminNew@123", newPassword: "Admin@1234" });
    expect(relog.status).toBe(200);
  });
});

describe("Doctors can reset a forgotten password", () => {
  it("resets a doctor password through forgot/reset and lets them log in", async () => {
    const doctor = await createListedDoctor("forgot");
    await request(app).post("/api/auth/forgot-password").send({ email: doctor.email });
    const row = await prisma.doctor.findUnique({ where: { email: doctor.email } });
    expect(row.resetToken).toBeTruthy();

    const reset = await request(app).post("/api/auth/reset-password").send({ token: row.resetToken, password: "DocReset123" });
    expect(reset.status).toBe(200);

    const login = await request(app).post("/api/auth/doctor/login").send({ email: doctor.email, password: "DocReset123" });
    expect(login.status).toBe(200);
  });
});

describe("Editing an approved profile does not hide the doctor", () => {
  it("keeps an approved doctor live, listed, and bookable after a profile edit", async () => {
    const doctor = await createListedDoctor("edit");
    const patient = await createPatient("edit");

    const edit = await request(app)
      .put("/api/doctor/profile")
      .set("Authorization", `Bearer ${doctor.token}`)
      .send({ bio: "updated bio", qualifications: "q", experience: "6", consultationFee: 1200, specialisation: "Cardiology" });
    expect(edit.status).toBe(200);
    expect(edit.body.doctor.profileStatus).toBe("APPROVED");

    const listed = (await request(app).get("/api/doctors")).body.doctors.some((d) => d.id === doctor.id);
    expect(listed).toBe(true);

    const booking = await book(doctor, patient, futureDate(8), "10:00 AM");
    expect(booking.status).toBe(201);
  });
});

describe("Rescheduling re-arms the reminder", () => {
  it("clears reminderSent when an appointment is rescheduled", async () => {
    const doctor = await createListedDoctor("remind");
    const patient = await createPatient("remind");
    const created = await book(doctor, patient, futureDate(4), "11:00 AM");
    const apptId = created.body.appointment.id;
    await prisma.appointment.update({ where: { id: apptId }, data: { reminderSent: true } });

    const res = await request(app)
      .patch(`/api/appointments/${apptId}/reschedule`)
      .set("Authorization", `Bearer ${patient.token}`)
      .send({ date: futureDate(9), time: "02:00 PM" });
    expect(res.status).toBe(200);

    const row = await prisma.appointment.findUnique({ where: { id: apptId } });
    expect(row.reminderSent).toBe(false);
  });
});

describe("Service fee and total are computed on the backend", () => {
  it("stores the service fee and total with the payment", async () => {
    const doctor = await createListedDoctor("pay");
    const patient = await createPatient("pay");
    const created = await book(doctor, patient, futureDate(3), "01:00 PM");
    const apptId = created.body.appointment.id;
    await prisma.appointment.update({ where: { id: apptId }, data: { status: "CONFIRMED" } });

    const res = await request(app)
      .post("/api/payments")
      .set("Authorization", `Bearer ${patient.token}`)
      .send({ appointmentId: apptId, cardName: "T", cardNumber: "4111111111111111", expiry: "12/30", cvv: "123" });

    expect(res.status).toBe(201);
    expect(res.body.payment.amount).toBe(1000);
    expect(res.body.payment.serviceFee).toBe(500);
    expect(res.body.payment.total).toBe(1500);
  });
});
