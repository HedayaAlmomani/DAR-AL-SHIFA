import { getDefaultClinicId } from "./test-setup.js";
import { jest } from "@jest/globals";

// Tiny auth limit for a fast, deterministic test. This file is isolated so the
// low limit never affects other suites (Jest gives each file its own modules).
process.env.AUTH_RATE_LIMIT_MAX = "4";
process.env.AUTH_RATE_LIMIT_WINDOW_MS = "60000";

const { default: request } = await import("supertest");
const { default: app }     = await import("../app.js");
const { default: prisma }  = await import("../lib/prisma.js");

const email = `sec_rate_${Date.now()}@gmail.com`;

beforeAll(async () => {
  await request(app).post("/api/auth/register").send({
    firstName: "Rate", lastName: "Limit", email, password: "password123", phone: "0770000000",
  });
});

afterAll(async () => {
  await prisma.patient.deleteMany({ where: { email } });
  await prisma.$disconnect();
});

describe("Auth endpoints are rate limited", () => {
  it("returns 429 once the login attempt limit is exceeded", async () => {
    let got429 = false;
    for (let i = 0; i < 10; i++) {
      const res = await request(app).post("/api/auth/login").send({ email, password: "wrong-password" });
      if (res.status === 429) { got429 = true; break; }
    }
    expect(got429).toBe(true);
  });
});
