import { getDefaultClinicId } from "./test-setup.js";
import { jest } from "@jest/globals";

// Email is mocked so forgot-password never hits SMTP.
jest.unstable_mockModule("../lib/email.js", () => ({
  sendEmail: jest.fn().mockResolvedValue(true),
  sendReminderEmail: jest.fn().mockResolvedValue(true),
}));

const { default: request } = await import("supertest");
const { default: app }     = await import("../app.js");
const { default: prisma }  = await import("../lib/prisma.js");

const S = `${Date.now()}`;
const PW = "password123";

async function registerPatient(email) {
  await request(app).post("/api/auth/register").send({
    firstName: "Sec", lastName: "Test", email, password: PW, phone: "0770000000",
  });
  return prisma.patient.findUnique({ where: { email } });
}
async function loginPatient(email, password = PW) {
  const res = await request(app).post("/api/auth/login").send({ email, password });
  return res;
}

const emails = [];
afterAll(async () => {
  await prisma.patient.deleteMany({ where: { email: { in: emails } } });
  await prisma.doctor.deleteMany({ where: { email: { in: emails } } });
  await prisma.$disconnect();
});

describe("Password reset is safe from filter-object injection", () => {
  it("rejects a non-string token instead of matching any account", async () => {
    const victim = `sec_victim_${S}@gmail.com`;
    emails.push(victim);
    await registerPatient(victim);
    await request(app).post("/api/auth/forgot-password").send({ email: victim });

    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: { contains: "" }, password: "Hacked1234" });

    expect(res.status).toBe(400);

    // The attacker's password must NOT work.
    const login = await loginPatient(victim, "Hacked1234");
    expect(login.status).toBe(401);
  });
});

describe("Sessions end when the password changes", () => {
  it("rejects a token issued before a password reset", async () => {
    const email = `sec_session_${S}@gmail.com`;
    emails.push(email);
    await registerPatient(email);

    const oldToken = (await loginPatient(email)).body.token;
    const before = await request(app)
      .get("/api/patient/profile")
      .set("Authorization", `Bearer ${oldToken}`);
    expect(before.status).toBe(200);

    await request(app).post("/api/auth/forgot-password").send({ email });
    const { resetToken } = await prisma.patient.findUnique({ where: { email } });
    await request(app).post("/api/auth/reset-password").send({ token: resetToken, password: "Brandnew123" });

    const after = await request(app)
      .get("/api/patient/profile")
      .set("Authorization", `Bearer ${oldToken}`);
    expect(after.status).toBe(401);
  });
});

describe("Suspended accounts are locked out", () => {
  it("blocks a suspended patient from logging in", async () => {
    const email = `sec_susp_patient_${S}@gmail.com`;
    emails.push(email);
    const patient = await registerPatient(email);
    await prisma.patient.update({ where: { id: patient.id }, data: { status: "SUSPENDED" } });

    const login = await loginPatient(email);
    expect(login.status).toBe(403);
  });

  it("blocks a patient suspended mid-session from protected routes", async () => {
    const email = `sec_susp_mid_${S}@gmail.com`;
    emails.push(email);
    const patient = await registerPatient(email);
    const token = (await loginPatient(email)).body.token;

    await prisma.patient.update({ where: { id: patient.id }, data: { status: "SUSPENDED" } });

    const res = await request(app)
      .get("/api/patient/profile")
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(403);
  });

  it("blocks a suspended doctor from logging in", async () => {
    const email = `sec_susp_doctor_${S}@gmail.com`;
    emails.push(email);
    await request(app).post("/api/auth/doctor/register").send({
      firstName: "Sus", lastName: "Doc", email, password: PW, phone: "0770000000", specialisation: "Cardiology",
    });
    const doc = await prisma.doctor.findUnique({ where: { email } });
    await prisma.doctor.update({ where: { id: doc.id }, data: { status: "SUSPENDED" } });

    const login = await request(app).post("/api/auth/doctor/login").send({ email, password: PW });
    expect(login.status).toBe(403);
  });
});

describe("HTTP hardening", () => {
  it("does not reflect an arbitrary *.vercel.app origin", async () => {
    const res = await request(app)
      .get("/api/doctors")
      .set("Origin", "https://attacker-site.vercel.app");
    expect(res.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("still allows the configured frontend origin", async () => {
    const res = await request(app)
      .get("/api/doctors")
      .set("Origin", "http://localhost:5173");
    expect(res.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
  });

  it("sends Helmet security headers and hides the Express fingerprint", async () => {
    const res = await request(app).get("/api/doctors");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});
