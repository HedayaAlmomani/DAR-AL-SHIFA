import { getDefaultClinicId } from "./test-setup.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const { default: request } = await import("supertest");
const { default: app }     = await import("../app.js");
const { default: prisma }  = await import("../lib/prisma.js");

const SUF = Date.now();
const sign = (id, role, email) => jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: "1d" });

let doctor, patA, patB, patC, tokenA, tokenB, tokenC;

const mkPatient = async (tag, hashed) =>
  prisma.patient.create({ data: { firstName: `Rev${tag}`, lastName: "Tester", email: `rev_${tag}_${SUF}@x.com`, password: hashed, phone: "0772222222" } });

beforeAll(async () => {
  const hashed = await bcrypt.hash("Test@1234", 10);
  doctor = await prisma.doctor.create({ data: { firstName: "Rev", lastName: "Doctor", email: `rev_doc_${SUF}@x.com`, password: hashed, phone: "0770000020", specialisation: "Cardiology", status: "APPROVED", profileStatus: "APPROVED", consultationFee: 1000 } });
  patA = await mkPatient("A", hashed);
  patB = await mkPatient("B", hashed);
  patC = await mkPatient("C", hashed);
  tokenA = sign(patA.id, "patient", patA.email);
  tokenB = sign(patB.id, "patient", patB.email);
  tokenC = sign(patC.id, "patient", patC.email);

  // A and B each completed an appointment with the doctor; C did not.
  await prisma.appointment.createMany({ data: [
    { patientId: patA.id, doctorId: doctor.id, date: new Date("2026-05-01T00:00:00.000Z"), time: "09:00 AM", status: "COMPLETED" },
    { patientId: patB.id, doctorId: doctor.id, date: new Date("2026-05-02T00:00:00.000Z"), time: "09:00 AM", status: "COMPLETED" },
  ] });
});

afterAll(async () => {
  await prisma.review.deleteMany({ where: { doctorId: doctor.id } });
  await prisma.appointment.deleteMany({ where: { doctorId: doctor.id } });
  await prisma.doctor.delete({ where: { id: doctor.id } });
  await prisma.patient.deleteMany({ where: { id: { in: [patA.id, patB.id, patC.id] } } });
  await prisma.$disconnect();
});

const postReview = (token, body) =>
  request(app).post("/api/reviews").set("Authorization", `Bearer ${token}`).send(body);

describe("doctor reviews", () => {
  it("rejects a review from a patient with no completed appointment", async () => {
    const res = await postReview(tokenC, { doctorId: doctor.id, rating: 5, comment: "Never saw them" });
    expect(res.status).toBe(403);
  });

  it("accepts a review after a completed appointment", async () => {
    const res = await postReview(tokenA, { doctorId: doctor.id, rating: 4, comment: "Very professional" });
    expect(res.status).toBe(201);
    expect(res.body.review.rating).toBe(4);
  });

  it("prevents a duplicate review by the same patient", async () => {
    const res = await postReview(tokenA, { doctorId: doctor.id, rating: 3 });
    expect(res.status).toBe(409);
  });

  it("rejects an out-of-range rating", async () => {
    expect((await postReview(tokenB, { doctorId: doctor.id, rating: 6 })).status).toBe(400);
    expect((await postReview(tokenB, { doctorId: doctor.id, rating: 0 })).status).toBe(400);
  });

  it("exposes the average rating and masked reviewer names publicly", async () => {
    const posted = await postReview(tokenB, { doctorId: doctor.id, rating: 2, comment: "Long wait" });
    expect(posted.status).toBe(201);

    const res = await request(app).get(`/api/reviews/doctor/${doctor.id}`);
    expect(res.status).toBe(200);
    expect(res.body.reviewCount).toBe(2);
    expect(res.body.averageRating).toBe(3); // (4 + 2) / 2
    expect(res.body.reviews).toHaveLength(2);
    const names = res.body.reviews.map((r) => r.patientName);
    expect(names.every((n) => /\.$/.test(n))).toBe(true); // "RevA T." style, last name masked
  });

  it("reports eligibility for the current patient", async () => {
    const a = await request(app).get(`/api/reviews/doctor/${doctor.id}/eligibility`).set("Authorization", `Bearer ${tokenA}`);
    expect(a.status).toBe(200);
    expect(a.body.hasCompleted).toBe(true);
    expect(a.body.alreadyReviewed).toBe(true);
    expect(a.body.canReview).toBe(false);

    const c = await request(app).get(`/api/reviews/doctor/${doctor.id}/eligibility`).set("Authorization", `Bearer ${tokenC}`);
    expect(c.body.hasCompleted).toBe(false);
    expect(c.body.canReview).toBe(false);
  });
});
