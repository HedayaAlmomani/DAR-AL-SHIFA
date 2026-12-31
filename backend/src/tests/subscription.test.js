// SaaS subscriptions: plans, clinic registration with a 14-day trial, doctor
// limits, what happens when a subscription ends, and platform-admin management.
import request from "supertest";
import bcrypt  from "bcryptjs";
import jwt     from "jsonwebtoken";
import app     from "../app.js";
import prisma  from "../lib/prisma.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import { GRACE_DAYS, LAPSE_DAYS, TRIAL_DAYS, addDays, effectiveDoctorLimit, getClinicAccess } from "../lib/subscription.js";

const SUFFIX = `${Date.now()}`;
const sign = (id, email, role) => jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: "1h" });
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const PASSWORD = "Test@1234";

const created = { clinics: [], patients: [], plans: [], admins: [] };
let superAdmin;
let superToken;
let patientToken;
let hashed;

// Registers a clinic through the API; returns { res, token, clinicId, adminId }.
const register = async (overrides = {}) => {
  const tag = Math.random().toString(36).slice(2, 8);
  const body = {
    clinicName:  `Sub Test Clinic ${tag}`,
    clinicNameAr: "عيادة اختبار",
    city:        "Irbid",
    clinicPhone: "+962 2 555 0100",
    firstName:   "Owner",
    lastName:    tag,
    email:       `sub_owner_${tag}_${SUFFIX}@gmail.com`,
    password:    PASSWORD,
    planCode:    "starter",
    ...overrides,
  };
  const res = await request(app).post("/api/clinics/register").send(body);
  if (res.body?.clinic?.id) created.clinics.push(res.body.clinic.id);
  return { res, body, token: res.body.token, clinicId: res.body.clinic?.id, adminId: res.body.admin?.id };
};

const makeDoctor = (clinicId, tag, extra = {}) =>
  prisma.doctor.create({
    data: {
      clinicId, firstName: "Sub", lastName: tag, email: `sub_doc_${tag}_${SUFFIX}_${Math.random().toString(36).slice(2, 6)}@gmail.com`,
      password: hashed, phone: "0770000000", specialisation: "General Practice", status: "PENDING",
      bio: "Bio", qualifications: "MBBS", experience: "5 years", consultationFee: 20, ...extra,
    },
  });

const setSubscription = (clinicId, data) => prisma.subscription.update({ where: { clinicId }, data });

beforeAll(async () => {
  hashed = await bcrypt.hash(PASSWORD, 10);
  superAdmin = await prisma.admin.create({
    data: { isSuperAdmin: true, email: `sub_super_${SUFFIX}@gmail.com`, password: hashed, firstName: "Sub", lastName: "Super" },
  });
  created.admins.push(superAdmin.id);
  superToken = sign(superAdmin.id, superAdmin.email, "admin");
  const patient = await prisma.patient.create({
    data: { firstName: "Sub", lastName: "Patient", email: `sub_patient_${SUFFIX}@gmail.com`, password: hashed, phone: "0770000000" },
  });
  created.patients.push(patient.id);
  patientToken = sign(patient.id, patient.email, "patient");
});

afterAll(async () => {
  const clinics = created.clinics;
  await prisma.appointment.deleteMany({ where: { clinicId: { in: clinics } } });
  await prisma.doctor.deleteMany({ where: { clinicId: { in: clinics } } });
  await prisma.notification.deleteMany({
    where: { OR: [{ clinicId: { in: clinics } }, { userType: "ADMIN", userId: superAdmin.id }] },
  });
  await prisma.auditLog.deleteMany({ where: { OR: [{ clinicId: { in: clinics } }, { actorId: superAdmin.id, actorType: "ADMIN" }] } });
  await prisma.admin.deleteMany({ where: { OR: [{ clinicId: { in: clinics } }, { id: { in: created.admins } }] } });
  await prisma.clinic.deleteMany({ where: { id: { in: clinics } } }); // subscriptions and history go with them
  await prisma.plan.deleteMany({ where: { id: { in: created.plans } } });
  await prisma.patient.deleteMany({ where: { id: { in: created.patients } } });
  await prisma.$disconnect();
});

// ── Access stages (pure) ────────────────────────────────────────────────────

describe("getClinicAccess", () => {
  const now = new Date("2027-03-01T12:00:00Z");
  const active = { status: "ACTIVE" };
  const trial = (endsInDays) => ({ status: "TRIALING", trialEndsAt: addDays(now, endsInDays) });
  const paid = (endsInDays) => ({ status: "ACTIVE", currentPeriodEnd: endsInDays == null ? null : addDays(now, endsInDays) });

  it("gives full access and a listing while the trial runs", () => {
    const a = getClinicAccess(active, trial(5), now);
    expect(a).toMatchObject({ stage: "TRIAL", access: "FULL", listed: true, daysLeft: 5 });
  });

  it("goes read-only and unlisted the moment a trial ends (no grace)", () => {
    expect(getClinicAccess(active, trial(-1), now)).toMatchObject({ stage: "EXPIRED", access: "READ_ONLY", listed: false, reason: "TRIAL_ENDED" });
  });

  it("keeps a paid clinic working during the grace period", () => {
    expect(getClinicAccess(active, paid(-(GRACE_DAYS - 1)), now)).toMatchObject({ stage: "GRACE", access: "FULL", listed: true });
  });

  it("goes read-only after the grace period and blocks after the lapse period", () => {
    expect(getClinicAccess(active, paid(-(GRACE_DAYS + 1)), now)).toMatchObject({ stage: "EXPIRED", access: "READ_ONLY", listed: false, reason: "EXPIRED" });
    expect(getClinicAccess(active, paid(-(LAPSE_DAYS + 1)), now)).toMatchObject({ stage: "LAPSED", access: "BLOCKED", listed: false });
  });

  it("treats an active subscription without an end date as running", () => {
    expect(getClinicAccess(active, paid(null), now)).toMatchObject({ stage: "ACTIVE", access: "FULL", listed: true, endsAt: null });
  });

  it("blocks a suspended clinic and hides a pending one whatever the dates", () => {
    expect(getClinicAccess({ status: "SUSPENDED" }, paid(30), now)).toMatchObject({ access: "BLOCKED", listed: false, reason: "CLINIC_SUSPENDED" });
    expect(getClinicAccess({ status: "PENDING" }, trial(5), now)).toMatchObject({ access: "FULL", listed: false });
  });

  it("makes a clinic without a subscription read-only", () => {
    expect(getClinicAccess(active, null, now)).toMatchObject({ stage: "NONE", access: "READ_ONLY", listed: false });
  });

  it("uses a per-clinic doctor limit before the plan's", () => {
    expect(effectiveDoctorLimit({ doctorLimit: 8, plan: { maxDoctors: null } })).toBe(8);
    expect(effectiveDoctorLimit({ doctorLimit: null, plan: { maxDoctors: 5 } })).toBe(5);
    expect(effectiveDoctorLimit({ doctorLimit: null, plan: { maxDoctors: null } })).toBeNull();
  });
});

// ── Plans and registration ──────────────────────────────────────────────────

describe("GET /api/plans", () => {
  it("lists the three launch plans with their doctor limits", async () => {
    const res = await request(app).get("/api/plans");
    expect(res.status).toBe(200);
    expect(res.body.trialDays).toBe(TRIAL_DAYS);
    const byCode = Object.fromEntries(res.body.plans.map((p) => [p.code, p]));
    expect(byCode.starter.maxDoctors).toBe(2);
    expect(byCode.professional.maxDoctors).toBe(5);
    expect(byCode.enterprise.maxDoctors).toBeNull();
  });
});

describe("POST /api/clinics/register", () => {
  it("creates a pending clinic, its admin and a 14-day trial, and signs the admin in", async () => {
    const before = Date.now();
    const { res, body, clinicId } = await register({ planCode: "professional", billingCycle: "YEARLY" });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.admin).toMatchObject({ email: body.email, clinicId, isSuperAdmin: false, role: "admin" });
    expect(res.body.clinic).toMatchObject({ status: "PENDING", city: "Irbid" });

    const sub = await prisma.subscription.findUnique({ where: { clinicId }, include: { plan: true, events: true } });
    expect(sub).toMatchObject({ status: "TRIALING", billingCycle: "YEARLY" });
    expect(sub.plan.code).toBe("professional");
    const days = (new Date(sub.trialEndsAt).getTime() - before) / 86400000;
    expect(days).toBeGreaterThan(TRIAL_DAYS - 0.01);
    expect(days).toBeLessThan(TRIAL_DAYS + 0.01);
    expect(sub.events.map((e) => e.type)).toEqual(["TRIAL_STARTED"]);

    const note = await prisma.notification.findFirst({ where: { userType: "ADMIN", userId: superAdmin.id, clinicId } });
    expect(note?.type).toBe("CLINIC_REGISTERED");
  });

  it("gives each clinic its own address on the site", async () => {
    const name = `Sub Same Name ${SUFFIX}`;
    const a = await register({ clinicName: name });
    const b = await register({ clinicName: name });
    const slugs = await prisma.clinic.findMany({ where: { id: { in: [a.clinicId, b.clinicId] } }, select: { slug: true } });
    expect(new Set(slugs.map((c) => c.slug)).size).toBe(2);
  });

  it("rejects an unknown city, an unknown plan, a weak password and a used email", async () => {
    expect((await register({ city: "Atlantis" })).res.body.errors[0].field).toBe("city");
    expect((await register({ planCode: "platinum" })).res.body.errors[0].field).toBe("planCode");
    expect((await register({ password: "short" })).res.status).toBe(400);
    const first = await register();
    const again = await register({ email: first.body.email.toUpperCase() });
    expect(again.res.status).toBe(409);
    expect(again.res.body.errors[0].field).toBe("email");
  });

  it("keeps a new clinic off the public site until it is approved, but doctors can join through its link", async () => {
    const { clinicId } = await register();
    const clinic = await prisma.clinic.findUnique({ where: { id: clinicId } });
    await makeDoctor(clinicId, "listed", { status: "APPROVED", profileStatus: "APPROVED" });

    const list = await request(app).get("/api/clinics");
    expect(list.body.clinics.map((c) => c.id)).not.toContain(clinicId);
    expect((await request(app).get(`/api/clinics/${clinic.slug}`)).status).toBe(404);

    const join = await request(app).get(`/api/clinics/join/${clinic.slug}`);
    expect(join.status).toBe(200);
    expect(join.body.clinic.name).toBe(clinic.name);

    const doc = await request(app).post("/api/auth/doctor/register").send({
      firstName: "Joining", lastName: "Doctor", email: `sub_join_${SUFFIX}@gmail.com`, password: PASSWORD,
      phone: "+962790000000", specialisation: "General Practice", clinicSlug: clinic.slug,
    });
    expect(doc.status).toBe(201);
    const row = await prisma.doctor.findUnique({ where: { email: `sub_join_${SUFFIX}@gmail.com` } });
    expect(row.clinicId).toBe(clinicId);
  });
});

// ── A clinic admin's own subscription ───────────────────────────────────────

describe("clinic admin subscription", () => {
  let token;
  let clinicId;

  beforeAll(async () => {
    ({ token, clinicId } = await register({ planCode: "starter" }));
  });

  it("shows the trial, seats, plans and the doctor join link", async () => {
    const res = await request(app).get("/api/admin/subscription").set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.access).toMatchObject({ stage: "TRIAL", access: "FULL" });
    expect(res.body.seats).toEqual({ used: 0, limit: 2, available: 2 });
    expect(res.body.plans.map((p) => p.code)).toEqual(expect.arrayContaining(["starter", "professional", "enterprise"]));
    expect(res.body.clinic.joinPath).toMatch(/^\/doctor\/register\?clinic=/);
  });

  it("switches plan during the trial", async () => {
    const res = await request(app).patch("/api/admin/subscription/plan").set(auth(token)).send({ planCode: "professional" });
    expect(res.status).toBe(200);
    expect(res.body.subscription.plan.code).toBe("professional");
    expect(res.body.seats.limit).toBe(5);
  });

  it("records an activation request and lets the admin withdraw it", async () => {
    const res = await request(app).post("/api/admin/subscription/request").set(auth(token))
      .send({ planCode: "professional", billingCycle: "YEARLY", note: "Invoice please" });
    expect(res.status).toBe(200);
    expect(res.body.subscription.request).toMatchObject({ billingCycle: "YEARLY", note: "Invoice please" });
    expect(res.body.subscription.request.plan.code).toBe("professional");
    const note = await prisma.notification.findFirst({ where: { userType: "ADMIN", userId: superAdmin.id, clinicId, type: "SUBSCRIPTION_REQUESTED" } });
    expect(note).toBeTruthy();

    const withdrawn = await request(app).delete("/api/admin/subscription/request").set(auth(token));
    expect(withdrawn.body.subscription.request).toBeNull();
  });

  it("is not available to platform admins, and clinic admins cannot manage other clinics", async () => {
    expect((await request(app).get("/api/admin/subscription").set(auth(superToken))).status).toBe(400);
    expect((await request(app).get("/api/admin/clinics").set(auth(token))).status).toBe(403);
    expect((await request(app).post("/api/admin/plans").set(auth(token)).send({ code: "x", name: "X" })).status).toBe(403);
    expect((await request(app).post(`/api/admin/clinics/${clinicId}/subscription/activate`).set(auth(token)).send({})).status).toBe(403);
  });
});

// ── Doctor limits ───────────────────────────────────────────────────────────

describe("doctor limit", () => {
  let token;
  let clinicId;
  let doctors;

  beforeAll(async () => {
    ({ token, clinicId } = await register({ planCode: "starter" }));
    doctors = await Promise.all(["one", "two", "three"].map((t) => makeDoctor(clinicId, t)));
  });

  const approve = (id) => request(app).patch(`/api/admin/doctors/${id}/status`).set(auth(token)).send({ status: "APPROVED" });
  const toggle = (id) => request(app).patch(`/api/admin/doctors/${id}/suspend`).set(auth(token));

  it("approves doctors up to the plan's limit and refuses one more", async () => {
    expect((await approve(doctors[0].id)).status).toBe(200);
    expect((await approve(doctors[1].id)).status).toBe(200);
    const third = await approve(doctors[2].id);
    expect(third.status).toBe(409);
    expect(third.body).toMatchObject({ code: "SEAT_LIMIT", limit: 2, used: 2 });
  });

  it("frees a seat when a doctor is suspended and checks it again on reactivation", async () => {
    expect((await toggle(doctors[0].id)).body.status).toBe("SUSPENDED");
    expect((await approve(doctors[2].id)).status).toBe(200);
    const back = await toggle(doctors[0].id);
    expect(back.status).toBe(409);
    expect(back.body.code).toBe("SEAT_LIMIT");
  });

  it("refuses a plan whose limit is below the active doctors", async () => {
    await request(app).patch("/api/admin/subscription/plan").set(auth(token)).send({ planCode: "professional" });
    await approve(doctors[0].id); // 3 active on Professional
    const down = await request(app).patch("/api/admin/subscription/plan").set(auth(token)).send({ planCode: "starter" });
    expect(down.status).toBe(409);
    expect(down.body).toMatchObject({ code: "SEAT_LIMIT", limit: 2, used: 3 });
  });
});

// ── When a subscription ends ────────────────────────────────────────────────

describe("expiry", () => {
  let token;
  let clinicId;
  let slug;
  let doctor;
  let doctorToken;
  const future = () => addDays(new Date(), 10).toISOString().slice(0, 10);

  beforeAll(async () => {
    ({ token, clinicId } = await register({ planCode: "professional" }));
    await prisma.clinic.update({ where: { id: clinicId }, data: { status: "ACTIVE" } });
    slug = (await prisma.clinic.findUnique({ where: { id: clinicId } })).slug;
    doctor = await makeDoctor(clinicId, "expiry", { status: "APPROVED", profileStatus: "APPROVED" });
    doctorToken = sign(doctor.id, doctor.email, "doctor");
  });

  const listedIds = async () => (await request(app).get("/api/doctors")).body.doctors.map((d) => d.id);
  const book = () => request(app).post("/api/appointments").set(auth(patientToken))
    .send({ doctorId: doctor.id, date: future(), time: "10:00 AM", reason: "Check-up" });

  it("lists an approved clinic while its trial runs", async () => {
    expect(await listedIds()).toContain(doctor.id);
    expect((await request(app).get(`/api/clinics/${slug}`)).status).toBe(200);
  });

  it("hides the clinic and refuses bookings once the trial has ended", async () => {
    await setSubscription(clinicId, { trialEndsAt: addDays(new Date(), -1) });
    expect(await listedIds()).not.toContain(doctor.id);
    expect((await request(app).get(`/api/doctors/${doctor.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/clinics/${slug}`)).status).toBe(404);
    const res = await book();
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("CLINIC_UNAVAILABLE");
  });

  it("makes staff read-only: reading works, changes are refused, renewing still works", async () => {
    const access = await request(app).get("/api/clinic-access").set(auth(doctorToken));
    expect(access.body.access).toMatchObject({ stage: "EXPIRED", access: "READ_ONLY", reason: "TRIAL_ENDED" });

    expect((await request(app).get("/api/admin/doctors").set(auth(token))).status).toBe(200);
    const change = await request(app).patch(`/api/admin/doctors/${doctor.id}/suspend`).set(auth(token));
    expect(change.status).toBe(402);
    expect(change.body).toMatchObject({ code: "CLINIC_READ_ONLY", reason: "TRIAL_ENDED" });

    expect((await request(app).get("/api/doctor/profile").set(auth(doctorToken))).status).toBe(200);
    expect((await request(app).put("/api/doctor/profile").set(auth(doctorToken)).send({ bio: "New" })).status).toBe(402);

    const ask = await request(app).post("/api/admin/subscription/request").set(auth(token)).send({ planCode: "professional" });
    expect(ask.status).toBe(200);
  });

  it("blocks staff a month after the end, except the Subscription page", async () => {
    await setSubscription(clinicId, { trialEndsAt: addDays(new Date(), -(LAPSE_DAYS + 1)) });
    const blocked = await request(app).get("/api/admin/doctors").set(auth(token));
    expect(blocked.status).toBe(402);
    expect(blocked.body.code).toBe("CLINIC_BLOCKED");
    expect((await request(app).get("/api/doctor/profile").set(auth(doctorToken))).status).toBe(402);
    expect((await request(app).get("/api/admin/subscription").set(auth(token))).status).toBe(200);
    expect((await request(app).get("/api/clinic-access").set(auth(doctorToken))).status).toBe(200);
  });

  it("keeps a paid clinic listed during the grace period", async () => {
    await setSubscription(clinicId, { status: "ACTIVE", currentPeriodEnd: addDays(new Date(), -(GRACE_DAYS - 2)) });
    expect(await listedIds()).toContain(doctor.id);
    expect((await request(app).patch(`/api/admin/doctors/${doctor.id}/profileStatus`).set(auth(token)).send({ profileStatus: "APPROVED" })).status).not.toBe(402);
  });
});

// ── Platform admin ──────────────────────────────────────────────────────────

describe("platform admin: clinics and subscriptions", () => {
  let token;
  let clinicId;

  beforeAll(async () => {
    ({ token, clinicId } = await register({ planCode: "starter" }));
    await request(app).post("/api/admin/subscription/request").set(auth(token)).send({ planCode: "professional", billingCycle: "MONTHLY" });
  });

  it("lists every clinic with its subscription, access and seats", async () => {
    const res = await request(app).get("/api/admin/clinics").set(auth(superToken));
    expect(res.status).toBe(200);
    const row = res.body.clinics.find((c) => c.id === clinicId);
    expect(row).toMatchObject({ status: "PENDING", seats: { used: 0, limit: 2 } });
    expect(row.subscription.request.plan.code).toBe("professional");
    expect(row.admins).toHaveLength(1);
  });

  it("approves a pending clinic", async () => {
    const res = await request(app).patch(`/api/admin/clinics/${clinicId}/status`).set(auth(superToken)).send({ status: "ACTIVE" });
    expect(res.status).toBe(200);
    expect(res.body.clinic.status).toBe("ACTIVE");
    expect(res.body.clinic.events[0].type).toBe("CLINIC_APPROVED");
  });

  it("activates the requested plan with a recorded payment, then renews from the end date", async () => {
    const before = Date.now();
    const res = await request(app).post(`/api/admin/clinics/${clinicId}/subscription/activate`).set(auth(superToken))
      .send({ amount: 49, paymentMethod: "CLIQ", paymentRef: "CLQ-1" });
    expect(res.status).toBe(200);
    const sub = res.body.clinic.subscription;
    expect(sub).toMatchObject({ status: "ACTIVE", billingCycle: "MONTHLY", request: null });
    expect(sub.plan.code).toBe("professional");
    // Paid during the trial: the trial days are kept and the paid month starts when it ends.
    expect(sub.currentPeriodStart).toBe(sub.trialEndsAt);
    expect(res.body.clinic.access.stage).toBe("ACTIVE");
    const firstEnd = new Date(sub.currentPeriodEnd);
    expect((firstEnd.getTime() - before) / 86400000).toBeGreaterThan(27);
    const event = res.body.clinic.events[0];
    expect(event).toMatchObject({ type: "ACTIVATED", amountFils: 49000, paymentMethod: "CLIQ", paymentRef: "CLQ-1" });

    const renewed = await request(app).post(`/api/admin/clinics/${clinicId}/subscription/activate`).set(auth(superToken))
      .send({ billingCycle: "YEARLY", amount: "490.000", paymentMethod: "BANK_TRANSFER" });
    expect(renewed.body.clinic.events[0].type).toBe("RENEWED");
    expect(new Date(renewed.body.clinic.subscription.currentPeriodStart).getTime()).toBe(firstEnd.getTime());
  });

  it("sets a custom doctor limit and end date, and rejects bad values", async () => {
    const res = await request(app).patch(`/api/admin/clinics/${clinicId}/subscription`).set(auth(superToken))
      .send({ planCode: "enterprise", doctorLimit: 12, currentPeriodEnd: null });
    expect(res.status).toBe(200);
    expect(res.body.clinic.seats.limit).toBe(12);
    expect(res.body.clinic.subscription.currentPeriodEnd).toBeNull();
    expect(res.body.clinic.access.stage).toBe("ACTIVE");

    const bad = await request(app).patch(`/api/admin/clinics/${clinicId}/subscription`).set(auth(superToken)).send({ doctorLimit: 0 });
    expect(bad.status).toBe(400);
    expect(bad.body.errors[0].field).toBe("doctorLimit");
  });

  it("suspends a clinic, which blocks its staff, and reactivates it", async () => {
    await request(app).patch(`/api/admin/clinics/${clinicId}/status`).set(auth(superToken)).send({ status: "SUSPENDED" });
    const blocked = await request(app).get("/api/admin/doctors").set(auth(token));
    expect(blocked.status).toBe(402);
    expect(blocked.body.reason).toBe("CLINIC_SUSPENDED");
    const res = await request(app).patch(`/api/admin/clinics/${clinicId}/status`).set(auth(superToken)).send({ status: "ACTIVE" });
    expect(res.body.clinic.events[0].type).toBe("CLINIC_REACTIVATED");
    expect((await request(app).get("/api/admin/doctors").set(auth(token))).status).toBe(200);
  });
});

describe("platform admin: plans", () => {
  const code = `sub-test-${SUFFIX}`;
  let planId;

  it("creates a plan and refuses a duplicate code", async () => {
    const res = await request(app).post("/api/admin/plans").set(auth(superToken))
      .send({ code, name: "Clinic Plus", nameAr: "العيادة بلس", maxDoctors: 3, monthlyPrice: 35, yearlyPrice: 350 });
    expect(res.status).toBe(201);
    planId = res.body.plan.id;
    created.plans.push(planId);
    expect(res.body.plan).toMatchObject({ maxDoctors: 3, monthlyPriceFils: 35000, yearlyPriceFils: 350000, clinicCount: 0 });
    const dup = await request(app).post("/api/admin/plans").set(auth(superToken)).send({ code, name: "Again" });
    expect(dup.status).toBe(409);
  });

  it("validates plan fields", async () => {
    const res = await request(app).post("/api/admin/plans").set(auth(superToken)).send({ code: "Bad Code", name: "X", monthlyPrice: -1 });
    expect(res.status).toBe(400);
    expect(res.body.errors.map((e) => e.field)).toEqual(expect.arrayContaining(["code", "name", "monthlyPrice"]));
  });

  it("edits a plan and hides it from new clinics", async () => {
    const res = await request(app).patch(`/api/admin/plans/${planId}`).set(auth(superToken)).send({ monthlyPrice: 39.5, isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.plan).toMatchObject({ monthlyPriceFils: 39500, isActive: false, code });
    const pub = await request(app).get("/api/plans");
    expect(pub.body.plans.map((p) => p.code)).not.toContain(code);
    expect((await register({ planCode: code })).res.status).toBe(400);
  });

  it("deletes an unused plan but not one a clinic uses", async () => {
    const used = await prisma.plan.findUnique({ where: { code: "starter" } });
    const inUse = await request(app).delete(`/api/admin/plans/${used.id}`).set(auth(superToken));
    expect(inUse.status).toBe(409);
    expect(inUse.body.code).toBe("PLAN_IN_USE");
    expect((await request(app).delete(`/api/admin/plans/${planId}`).set(auth(superToken))).status).toBe(200);
    created.plans = created.plans.filter((id) => id !== planId);
  });
});
