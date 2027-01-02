// The clinics a doctor can choose on the registration form (GET /api/auth/doctor/clinics):
// approved by the platform, with a running trial or subscription, and, unlike the
// public directory, with or without approved doctors. The test creates its own
// clinics and removes only those (the test database is shared with development).
import request from "supertest";
import app     from "../app.js";
import prisma  from "../lib/prisma.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import { subscribeClinics } from "./test-setup.js";

const SUFFIX = `${Date.now()}`;
const DAY = 86400000;
const created = [];

const makeClinic = async (tag, status = "ACTIVE") => {
  const clinic = await prisma.clinic.create({
    data: { name: `Signup ${tag} ${SUFFIX}`, slug: `signup-${tag}-${SUFFIX}`, city: "Amman", status },
  });
  created.push(clinic.id);
  return clinic;
};

let planId;
const subscribe = (clinicId, data) => prisma.subscription.create({ data: { clinicId, planId, ...data } });

const clinics = {};

beforeAll(async () => {
  planId = (await prisma.plan.findUnique({ where: { code: "starter" } })).id;

  clinics.trial = await makeClinic("trial");
  await subscribe(clinics.trial.id, { status: "TRIALING", trialEndsAt: new Date(Date.now() + 10 * DAY) });

  clinics.paid = await makeClinic("paid");
  await subscribeClinics(clinics.paid.id); // active, no end date

  clinics.pending = await makeClinic("pending", "PENDING");
  await subscribe(clinics.pending.id, { status: "TRIALING", trialEndsAt: new Date(Date.now() + 10 * DAY) });

  clinics.suspended = await makeClinic("suspended", "SUSPENDED");
  await subscribeClinics(clinics.suspended.id);

  clinics.trialOver = await makeClinic("trialover");
  await subscribe(clinics.trialOver.id, { status: "TRIALING", trialEndsAt: new Date(Date.now() - DAY) });

  clinics.lapsed = await makeClinic("lapsed");
  await subscribe(clinics.lapsed.id, { status: "ACTIVE", currentPeriodStart: new Date(Date.now() - 90 * DAY), currentPeriodEnd: new Date(Date.now() - 60 * DAY) });

  clinics.noSubscription = await makeClinic("nosub");
});

afterAll(async () => {
  if (!created.every(Number.isInteger)) throw new Error("Refusing cleanup with a missing id");
  await prisma.clinic.deleteMany({ where: { id: { in: created } } }); // subscriptions go with them
  await prisma.$disconnect();
});

const slugsOf = (res) => res.body.clinics.map((c) => c.slug);

describe("GET /api/auth/doctor/clinics", () => {
  it("lists approved clinics with a running trial or subscription, even without doctors", async () => {
    const res = await request(app).get("/api/auth/doctor/clinics");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(slugsOf(res)).toEqual(expect.arrayContaining([clinics.trial.slug, clinics.paid.slug]));
  });

  it("leaves out clinics awaiting approval, suspended ones, and ones whose trial or subscription has ended", async () => {
    const slugs = slugsOf(await request(app).get("/api/auth/doctor/clinics"));
    for (const key of ["pending", "suspended", "trialOver", "lapsed", "noSubscription"]) {
      expect(slugs).not.toContain(clinics[key].slug);
    }
  });

  it("returns only what the picker shows", async () => {
    const res = await request(app).get("/api/auth/doctor/clinics");
    const trial = res.body.clinics.find((c) => c.slug === clinics.trial.slug);
    expect(trial).toEqual({ id: clinics.trial.id, slug: clinics.trial.slug, name: clinics.trial.name, nameAr: null, city: "Amman" });
  });

  it("keeps the public directory to clinics that have an approved doctor", async () => {
    const slugs = slugsOf(await request(app).get("/api/clinics"));
    expect(slugs).not.toContain(clinics.trial.slug);
    expect(slugs).not.toContain(clinics.paid.slug);
  });
});
