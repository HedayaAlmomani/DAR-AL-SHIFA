// Walk-in patients: clinic patient files for people without an account, and
// appointments clinic staff book for them through the same rules as online
// bookings. The test creates its own clinics, staff and patient, and removes
// only the rows it created (the test database is shared with development).
import request from "supertest";
import bcrypt  from "bcryptjs";
import jwt     from "jsonwebtoken";
import app     from "../app.js";
import prisma  from "../lib/prisma.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import { subscribeClinics } from "./test-setup.js";
import { dayOfWeekUTC } from "../lib/slots.js";
import { normalisePhone, parsePatientFile } from "../controllers/walkIn.controller.js";

const SUFFIX = `${Date.now()}`;
const sign = (id, email, role) => jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: "1h" });
const auth = (token) => ({ Authorization: `Bearer ${token}` });

// Two days ahead, so "today" in UTC and in local time are both earlier.
const DATE = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
const PAST = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);

const created = { clinics: [], doctors: [], admins: [], patients: [] };
const ids = (list) => {
  if (!list.every(Number.isInteger)) throw new Error("Refusing cleanup with a missing id");
  return { in: list };
};

let clinicA, clinicB, doctorA, doctorA2, doctorB, adminA, superAdmin, patient;
let tokens;

const makeDoctor = async (clinicId, tag) => {
  const doctor = await prisma.doctor.create({
    data: {
      clinicId, firstName: "Walk", lastName: tag, email: `walkin_doc_${tag}_${SUFFIX}@gmail.com`,
      password: "x", phone: "0770000000", specialisation: "General Practice",
      status: "APPROVED", profileStatus: "APPROVED", consultationFee: 25, appointmentDuration: 30,
      bio: "Bio", qualifications: "MBBS", experience: "5 years",
    },
  });
  created.doctors.push(doctor.id);
  await prisma.availability.create({
    data: { doctorId: doctor.id, day: dayOfWeekUTC(DATE), startTime: "09:00", endTime: "11:00", isActive: true },
  });
  return doctor;
};

const NEW_PATIENT = { firstName: "Huda", lastName: `Walkin${SUFFIX.slice(-5)}`, phone: "+962 79 555 1234", email: "huda@example.test" };

beforeAll(async () => {
  const hashed = await bcrypt.hash("Test@1234", 10);
  clinicA = await prisma.clinic.create({ data: { name: "Walk-in Clinic A", slug: `walkin-a-${SUFFIX}`, city: "Amman" } });
  clinicB = await prisma.clinic.create({ data: { name: "Walk-in Clinic B", slug: `walkin-b-${SUFFIX}`, city: "Irbid" } });
  created.clinics.push(clinicA.id, clinicB.id);
  await subscribeClinics(clinicA.id, clinicB.id);

  doctorA  = await makeDoctor(clinicA.id, "a1");
  doctorA2 = await makeDoctor(clinicA.id, "a2");
  doctorB  = await makeDoctor(clinicB.id, "b1");

  adminA = await prisma.admin.create({
    data: { clinicId: clinicA.id, email: `walkin_admin_${SUFFIX}@gmail.com`, password: hashed, firstName: "Front", lastName: "Desk" },
  });
  superAdmin = await prisma.admin.create({
    data: { isSuperAdmin: true, email: `walkin_super_${SUFFIX}@gmail.com`, password: hashed, firstName: "Plat", lastName: "Form" },
  });
  created.admins.push(adminA.id, superAdmin.id);

  patient = await prisma.patient.create({
    data: { firstName: "Online", lastName: "Patient", email: `walkin_patient_${SUFFIX}@gmail.com`, password: hashed, phone: "0770000001" },
  });
  created.patients.push(patient.id);

  tokens = {
    doctorA:  sign(doctorA.id, doctorA.email, "doctor"),
    doctorA2: sign(doctorA2.id, doctorA2.email, "doctor"),
    doctorB:  sign(doctorB.id, doctorB.email, "doctor"),
    adminA:   sign(adminA.id, adminA.email, "admin"),
    super:    sign(superAdmin.id, superAdmin.email, "admin"),
    patient:  sign(patient.id, patient.email, "patient"),
  };
});

afterAll(async () => {
  const clinics = ids(created.clinics);
  await prisma.appointment.deleteMany({ where: { doctorId: ids(created.doctors) } }); // payments go with them
  await prisma.clinicPatient.deleteMany({ where: { clinicId: clinics } });
  await prisma.doctor.deleteMany({ where: { id: ids(created.doctors) } }); // availability and blocks go with them
  await prisma.notification.deleteMany({ where: { clinicId: clinics } });
  await prisma.auditLog.deleteMany({ where: { clinicId: clinics } });
  await prisma.admin.deleteMany({ where: { id: ids(created.admins) } });
  await prisma.clinic.deleteMany({ where: { id: clinics } }); // subscriptions go with them
  await prisma.patient.deleteMany({ where: { id: ids(created.patients) } });
  await prisma.$disconnect();
});

describe("patient file validation", () => {
  it("stores phone numbers without spaces or punctuation", () => {
    expect(normalisePhone(" +962 (79) 555-1234 ")).toBe("+962795551234");
    expect(normalisePhone("0795551234")).toBe("0795551234");
  });

  it("requires names and a real phone number, and checks optional fields", () => {
    expect(parsePatientFile({ lastName: "X", phone: "0795551234" }).error).toMatch(/name/);
    expect(parsePatientFile({ firstName: "A", lastName: "B", phone: "12" }).error).toMatch(/7 to 15 digits/);
    expect(parsePatientFile({ firstName: "A", lastName: "B", phone: "07x9" }).error).toMatch(/only contain/);
    expect(parsePatientFile({ firstName: "A", lastName: "B", phone: "0795551234", email: "nope" }).error).toMatch(/email/);
    expect(parsePatientFile({ firstName: "A", lastName: "B", phone: "0795551234", dateOfBirth: "2999-01-01" }).error).toMatch(/birth/);
    expect(parsePatientFile({ firstName: " A ", lastName: "B", phone: "0795551234", email: "A@B.TEST" }).data)
      .toMatchObject({ firstName: "A", email: "a@b.test", dateOfBirth: null });
  });
});

describe("walk-in bookings", () => {
  let fileId;
  let walkInId;

  it("lists the doctor's free slots for the day", async () => {
    const res = await request(app).get(`/api/doctor/walk-in/slots?date=${DATE}`).set(auth(tokens.doctorA));
    expect(res.status).toBe(200);
    expect(res.body.slots).toEqual(["09:00 AM", "09:30 AM", "10:00 AM", "10:30 AM"]);
  });

  it("lets a doctor book a walk-in with a new patient file, confirmed straight away", async () => {
    const res = await request(app).post("/api/doctor/appointments").set(auth(tokens.doctorA))
      .send({ date: DATE, time: "09:00 AM", reason: "Fever", patient: NEW_PATIENT });
    expect(res.status).toBe(201);
    expect(res.body.appointment).toMatchObject({
      status: "CONFIRMED", source: "WALK_IN", walkIn: true, patientId: null,
      patientName: `Huda ${NEW_PATIENT.lastName}`, patientPhone: "+962795551234",
    });
    fileId = res.body.appointment.clinicPatientId;
    walkInId = res.body.appointment.id;
    expect(res.body.appointment.patientKey).toBe(`C${fileId}`);

    const file = await prisma.clinicPatient.findUnique({ where: { id: fileId } });
    expect(file).toMatchObject({ clinicId: clinicA.id, createdByType: "DOCTOR", createdById: doctorA.id });
    const appt = await prisma.appointment.findUnique({ where: { id: walkInId } });
    expect(appt).toMatchObject({ clinicId: clinicA.id, createdByType: "DOCTOR", createdById: doctorA.id });

    const audit = await prisma.auditLog.findFirst({ where: { action: "WALK_IN_BOOKED", targetId: walkInId } });
    expect(audit).toMatchObject({ actorType: "DOCTOR", actorId: doctorA.id, clinicId: clinicA.id });
  });

  it("removes the booked slot from the free slots", async () => {
    const res = await request(app).get(`/api/doctor/walk-in/slots?date=${DATE}`).set(auth(tokens.doctorA));
    expect(res.body.slots).not.toContain("09:00 AM");
  });

  it("never double-books: not for staff, and not for a patient booking online", async () => {
    const again = await request(app).post("/api/doctor/appointments").set(auth(tokens.doctorA))
      .send({ date: DATE, time: "09:00 AM", clinicPatientId: fileId });
    expect(again.status).toBe(409);

    const online = await request(app).post("/api/appointments").set(auth(tokens.patient))
      .send({ doctorId: doctorA.id, date: DATE, time: "09:00 AM" });
    expect(online.status).toBe(409);
  });

  it("keeps the doctor's hours and blocked time", async () => {
    const outside = await request(app).post("/api/doctor/appointments").set(auth(tokens.doctorA))
      .send({ date: DATE, time: "03:00 PM", clinicPatientId: fileId });
    expect(outside.status).toBe(400);

    await prisma.blockedSlot.create({
      data: { doctorId: doctorA.id, date: new Date(`${DATE}T00:00:00.000Z`), startTime: "10:30", endTime: "11:00", reason: "Meeting" },
    });
    const blocked = await request(app).post("/api/doctor/appointments").set(auth(tokens.doctorA))
      .send({ date: DATE, time: "10:30 AM", clinicPatientId: fileId });
    expect(blocked.status).toBe(409);
  });

  it("still books online appointments as pending", async () => {
    const res = await request(app).post("/api/appointments").set(auth(tokens.patient))
      .send({ doctorId: doctorA.id, date: DATE, time: "09:30 AM" });
    expect(res.status).toBe(201);
    expect(res.body.appointment).toMatchObject({ status: "PENDING", source: "ONLINE", patientId: patient.id, clinicPatientId: null });
  });

  it("finds the file by phone or name, and offers it instead of a duplicate", async () => {
    // Typed the local way ("079…"), the number still finds the stored "+96279…".
    const byPhone = await request(app).get("/api/doctor/clinic-patients?search=079 555 1").set(auth(tokens.doctorA2));
    expect(byPhone.status).toBe(200);
    expect(byPhone.body.patients.map((p) => p.id)).toContain(fileId);
    const byName = await request(app).get(`/api/doctor/clinic-patients?search=huda ${NEW_PATIENT.lastName.toLowerCase()}`).set(auth(tokens.doctorA2));
    expect(byName.body.patients[0]).toMatchObject({ id: fileId, visits: 1 });

    const dup = await request(app).post("/api/doctor/clinic-patients").set(auth(tokens.doctorA2)).send({ ...NEW_PATIENT, phone: "+962795551234" });
    expect(dup.status).toBe(409);
    expect(dup.body).toMatchObject({ code: "DUPLICATE_PATIENT", patient: { id: fileId } });
  });

  it("keeps patient files inside their clinic", async () => {
    const search = await request(app).get("/api/doctor/clinic-patients?search=huda").set(auth(tokens.doctorB));
    expect(search.body.patients.map((p) => p.id)).not.toContain(fileId);

    const book = await request(app).post("/api/doctor/appointments").set(auth(tokens.doctorB))
      .send({ date: DATE, time: "09:00 AM", clinicPatientId: fileId });
    expect(book.status).toBe(404);
  });

  it("lets a clinic admin book any of the clinic's doctors, and tells the doctor", async () => {
    const res = await request(app).post("/api/admin/appointments").set(auth(tokens.adminA))
      .send({ doctorId: doctorA2.id, date: DATE, time: "10:00 AM", clinicPatientId: fileId });
    expect(res.status).toBe(201);
    expect(res.body.appointment).toMatchObject({ doctorId: doctorA2.id, status: "CONFIRMED", walkIn: true });

    const note = await prisma.notification.findFirst({ where: { userType: "DOCTOR", userId: doctorA2.id, type: "WALK_IN_BOOKED" } });
    expect(note).not.toBeNull();

    const slots = await request(app).get(`/api/admin/walk-in/slots?doctorId=${doctorA2.id}&date=${DATE}`).set(auth(tokens.adminA));
    expect(slots.status).toBe(200);
    expect(slots.body.slots).not.toContain("10:00 AM");
  });

  it("does not let a clinic admin book another clinic's doctor, nor a platform admin act as a front desk", async () => {
    const other = await request(app).post("/api/admin/appointments").set(auth(tokens.adminA))
      .send({ doctorId: doctorB.id, date: DATE, time: "09:00 AM", clinicPatientId: fileId });
    expect(other.status).toBe(404);

    const otherSlots = await request(app).get(`/api/admin/walk-in/slots?doctorId=${doctorB.id}&date=${DATE}`).set(auth(tokens.adminA));
    expect(otherSlots.status).toBe(404);

    const platform = await request(app).post("/api/admin/appointments").set(auth(tokens.super))
      .send({ doctorId: doctorA.id, date: DATE, time: "10:30 AM", patient: NEW_PATIENT });
    expect(platform.status).toBe(403);
  });

  it("shows walk-ins in the doctor's lists and the clinic's appointment list", async () => {
    const list = await request(app).get("/api/doctor/appointments").set(auth(tokens.doctorA));
    expect(list.status).toBe(200);
    expect(list.body.appointments.find((a) => a.id === walkInId)).toMatchObject({
      walkIn: true, patientKey: `C${fileId}`, patientName: `Huda ${NEW_PATIENT.lastName}`, noShowCount: 0,
    });

    const schedule = await request(app).get(`/api/doctor/schedule?startDate=${DATE}&endDate=${DATE}`).set(auth(tokens.doctorA));
    expect(schedule.status).toBe(200);
    expect(schedule.body.appointments.find((a) => a.id === walkInId)).toMatchObject({ walkIn: true, patientPhone: "+962795551234" });

    const dashboard = await request(app).get("/api/doctor/dashboard").set(auth(tokens.doctorA));
    expect(dashboard.status).toBe(200);

    const clinic = await request(app).get(`/api/admin/appointments?from=${DATE}&to=${DATE}`).set(auth(tokens.adminA));
    expect(clinic.status).toBe(200);
    const rows = clinic.body.appointments;
    expect(rows.map((a) => a.time)).toEqual(["09:00 AM", "09:30 AM", "10:00 AM"]);
    expect(rows.every((a) => a.clinicId === clinicA.id)).toBe(true);
    expect(rows.find((a) => a.id === walkInId)).toMatchObject({ source: "WALK_IN", createdByType: "DOCTOR" });
  });

  it("records the clinic payment when a walk-in visit is completed", async () => {
    const res = await request(app).patch(`/api/doctor/appointments/${walkInId}/complete`).set(auth(tokens.doctorA))
      .send({ paymentMethod: "CARD" });
    expect(res.status).toBe(200);
    const payment = await prisma.payment.findUnique({ where: { appointmentId: walkInId } });
    expect(payment).toMatchObject({ patientId: null, clinicPatientId: fileId, amount: 25, cardLast4: "CARD" });

    const earnings = await request(app).get("/api/doctor/earnings").set(auth(tokens.doctorA));
    expect(earnings.body.data.find((e) => e.appointmentId === walkInId)).toMatchObject({ walkIn: true, patientName: `Huda ${NEW_PATIENT.lastName}` });
  });

  it("tracks no-shows and notes per patient file", async () => {
    const past = await prisma.appointment.create({
      data: {
        clinicId: clinicA.id, doctorId: doctorA.id, clinicPatientId: fileId, date: new Date(`${PAST}T00:00:00.000Z`),
        time: "09:00 AM", status: "CONFIRMED", source: "WALK_IN", createdByType: "DOCTOR", createdById: doctorA.id,
        notes: "Follow up in a week",
      },
    });
    const res = await request(app).patch(`/api/doctor/appointments/${past.id}/no-show`).set(auth(tokens.doctorA));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ noShowCount: 1, repeatNoShow: false });

    const notes = await request(app).get(`/api/doctor/clinic-patients/${fileId}/notes`).set(auth(tokens.doctorA));
    expect(notes.status).toBe(200);
    expect(notes.body).toMatchObject({ noShowCount: 1 });
    expect(notes.body.notes.map((n) => n.summary)).toContain("Follow up in a week");

    const report = await request(app).get("/api/admin/no-shows").set(auth(tokens.adminA));
    expect(report.status).toBe(200);
    expect(report.body.patients.find((p) => p.patientKey === `C${fileId}`)).toMatchObject({ walkIn: true, noShowCount: 1, patientId: null });
  });

  it("lets the database accept exactly one kind of patient per appointment", async () => {
    const base = { clinicId: clinicA.id, doctorId: doctorA.id, date: new Date(`${PAST}T00:00:00.000Z`), status: "CANCELLED" };
    await expect(prisma.appointment.create({ data: { ...base, time: "10:00 AM" } })).rejects.toThrow();
    await expect(prisma.appointment.create({ data: { ...base, time: "10:30 AM", patientId: patient.id, clinicPatientId: fileId } })).rejects.toThrow();
  });
});
