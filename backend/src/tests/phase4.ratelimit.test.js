import { getDefaultClinicId } from "./test-setup.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

// Tiny review limit for a fast, deterministic test. Restored in afterAll so the
// low ceiling never leaks into other suites (modules are per-file, env is not).
process.env.REVIEW_RATE_LIMIT_MAX = "3";
process.env.REVIEW_RATE_LIMIT_WINDOW_MS = "60000";

const { default: request } = await import("supertest");
const { default: app }     = await import("../app.js");
const { default: prisma }  = await import("../lib/prisma.js");

const SUF = Date.now();
const sign = (id, role, email) => jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: "1d" });

let doctor, patient, patientToken;

beforeAll(async () => {
  const clinicId = await getDefaultClinicId();
  const hashed = await bcrypt.hash("Test@1234", 10);
  doctor = await prisma.doctor.create({
    data: { clinicId, firstName: "RL", lastName: "Doctor", email: `rl_doc_${SUF}@x.com`, password: hashed, phone: "0770000051", specialisation: "Cardiology", status: "APPROVED", profileStatus: "APPROVED", consultationFee: 1000 },
  });
  patient = await prisma.patient.create({
    data: { firstName: "RL", lastName: "Patient", email: `rl_pat_${SUF}@x.com`, password: hashed, phone: "0770000052" },
  });
  patientToken = sign(patient.id, "patient", patient.email);
});

afterAll(async () => {
  delete process.env.REVIEW_RATE_LIMIT_MAX;
  delete process.env.REVIEW_RATE_LIMIT_WINDOW_MS;
  await prisma.doctor.delete({ where: { id: doctor.id } });
  await prisma.patient.delete({ where: { id: patient.id } });
  await prisma.$disconnect();
});

describe("review submission is rate limited", () => {
  it("returns 429 once the submission limit is exceeded", async () => {
    // These requests are rejected on their merits (no completed appointment →
    // 403), but they still count toward the limiter, which sits before the
    // controller — so we eventually see a 429.
    let got429 = false;
    for (let i = 0; i < 8; i++) {
      const res = await request(app)
        .post("/api/reviews")
        .set("Authorization", `Bearer ${patientToken}`)
        .send({ doctorId: doctor.id, rating: 5, comment: "x" });
      if (res.status === 429) { got429 = true; break; }
    }
    expect(got429).toBe(true);
  });
});
