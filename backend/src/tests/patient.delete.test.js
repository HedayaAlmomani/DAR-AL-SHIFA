import { getDefaultClinicId } from "./test-setup.js";
import request from "supertest";
import app from "../app.js";
import prisma from "../lib/prisma.js";
import jwt from "jsonwebtoken";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";

const TEST_EMAIL = "delete_test_unique@gmail.com";
let token;
let patientId;

describe("DELETE /api/patient/account", () => {

  beforeAll(async () => {
    // Register a test patient
    const res = await request(app)
      .post("/api/auth/register")
      .send({
        firstName: "Delete",
        lastName:  "Test",
        email:     TEST_EMAIL,
        password:  "password123",
        phone:     "0771234567"
      });

    // Login to get token
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({
        email:    TEST_EMAIL,
        password: "password123"
      });

    token = loginRes.body.token;

    const p = await prisma.patient.findUnique({ where: { email: TEST_EMAIL } });
    patientId = p?.id;
  });

  afterAll(async () => {
    // The account may have been anonymized (email changed), so clean up by id too.
    if (patientId) {
      await prisma.appointment.deleteMany({ where: { patientId } });
      await prisma.auditLog.deleteMany({ where: { targetType: "Patient", targetId: patientId } });
      await prisma.patient.deleteMany({ where: { id: patientId } });
    }
    await prisma.patient.deleteMany({ where: { email: TEST_EMAIL } });
    await prisma.$disconnect();
  });

  it("should return 401 if no token provided", async () => {
    const res = await request(app)
      .delete("/api/patient/account");

    expect(res.status).toBe(401);
  });

  it("should return 401 if token is invalid", async () => {
    const res = await request(app)
      .delete("/api/patient/account")
      .set("Authorization", "Bearer invalidtoken");

    expect(res.status).toBe(401);
  });

  it("should return 403 if role is not patient", async () => {
    // Use a real doctor account so authentication passes and the request is
    // rejected by role authorization rather than the account lookup.
const clinicId = await getDefaultClinicId();
    const doctor = await prisma.doctor.create({
      data: {
        clinicId,
        firstName:      "Role",
        lastName:       "Doctor",
        email:          "delete_role_doctor@gmail.com",
        password:       "x",
        phone:          "0770000001",
        specialisation: "Cardiology",
        status:         "APPROVED",
      },
    });
    const doctorToken = jwt.sign(
      { id: doctor.id, email: doctor.email, role: "doctor" },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

    const res = await request(app)
      .delete("/api/patient/account")
      .set("Authorization", `Bearer ${doctorToken}`);

    expect(res.status).toBe(403);

    await prisma.doctor.delete({ where: { id: doctor.id } });
  });

  it("should delete patient account successfully", async () => {
    const res = await request(app)
      .delete("/api/patient/account")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe("Account deleted successfully.");
  });

  it("should reject the token after the patient is deleted", async () => {
    // Security hardening: a token whose account no longer exists must be
    // rejected at authentication (401) before reaching the controller.
    const res = await request(app)
      .delete("/api/patient/account")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

});