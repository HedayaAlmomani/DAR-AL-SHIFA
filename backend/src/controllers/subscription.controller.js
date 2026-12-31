import bcrypt from "bcryptjs";
import prisma from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
import { notify } from "../lib/notify.js";
import { issueAdminSession } from "../lib/adminSession.js";
import { normaliseCity } from "../lib/jordanCities.js";
import {
  BILLING_CYCLES,
  PLAN_SELECT,
  SUBSCRIPTION_INCLUDE,
  TRIAL_DAYS,
  countSeatsUsed,
  describeSubscription,
  getClinicAccess,
  recordSubscriptionEvent,
  startTrial,
} from "../lib/subscription.js";

// Clinic registration, plans, and a clinic admin's own subscription.
// Platform-admin management lives in platform.controller.js.

const actorOf = (req) => ({ actorType: "ADMIN", actorId: req.user?.id ?? null, actorName: req.user?.email ?? null });
const fieldError = (field, message) => ({ success: false, errors: [{ field, message }] });
const text = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
const optionalText = (v) => text(v) || null;
const isoDay = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "no end date");

export const CLINIC_SUMMARY_SELECT = { id: true, name: true, nameAr: true, slug: true, city: true, status: true };

// Plans offered to clinics, cheapest first.
export const listActivePlans = () =>
  prisma.plan.findMany({ where: { isActive: true }, select: PLAN_SELECT, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });

export const findActivePlan = (code) =>
  typeof code === "string" && code.trim()
    ? prisma.plan.findFirst({ where: { code: code.trim().toLowerCase(), isActive: true } })
    : null;

const limitOf = (plan) => plan.maxDoctors;

// Response when a plan's doctor limit is below the doctors already active.
export const tooManyDoctorsResponse = (limit, used) => ({
  success: false,
  code:    "SEAT_LIMIT",
  message: `This plan allows ${limit} active doctor${limit === 1 ? "" : "s"}, but ${used} ${used === 1 ? "is" : "are"} active. Suspend doctors first or choose a larger plan.`,
  limit,
  used,
});

export const notifyPlatformAdmins = async ({ type, title, message, link, clinicId }) => {
  const admins = await prisma.admin.findMany({ where: { isSuperAdmin: true }, select: { id: true } });
  await Promise.all(admins.map((a) => notify({ userType: "ADMIN", userId: a.id, type, title, message, link, clinicId })));
};

export const notifyClinicAdmins = async (clinicId, { type, title, message, link = "/admin/subscription" }) => {
  const admins = await prisma.admin.findMany({ where: { clinicId, isSuperAdmin: false }, select: { id: true } });
  await Promise.all(admins.map((a) => notify({ userType: "ADMIN", userId: a.id, type, title, message, link, clinicId })));
};

// "Amman Family Health" → "amman-family-health"; names without Latin letters get "clinic".
const slugify = (name) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");

const uniqueSlug = async (db, name) => {
  const base = slugify(name) || "clinic";
  for (let i = 1; i <= 50; i += 1) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (!(await db.clinic.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
};

// GET /api/plans — public: the plans a clinic can choose.
export const getPublicPlans = async (_req, res) => {
  try {
    return res.status(200).json({ success: true, trialDays: TRIAL_DAYS, plans: await listActivePlans() });
  } catch (err) {
    console.error("getPublicPlans error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// POST /api/clinics/register — public: a clinic signs up with an admin account
// and a 14-day free trial of the chosen plan. The new admin is signed in. The
// clinic is PENDING (not listed for patients) until a platform admin approves it.
export const registerClinic = async (req, res) => {
  const b = req.body ?? {};
  const city = normaliseCity(text(b.city));
  if (!city) return res.status(400).json(fieldError("city", "Please choose a city in Jordan"));

  const billingCycle = b.billingCycle == null || b.billingCycle === "" ? "MONTHLY" : b.billingCycle;
  if (!BILLING_CYCLES.includes(billingCycle)) {
    return res.status(400).json(fieldError("billingCycle", "Billing cycle must be MONTHLY or YEARLY"));
  }

  try {
    const plan = await findActivePlan(b.planCode);
    if (!plan) return res.status(400).json(fieldError("planCode", "Please choose a plan"));

    const email = text(b.email);
    const taken = await prisma.admin.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
    if (taken) {
      return res.status(409).json({ success: false, message: "An account with this email already exists", errors: [{ field: "email", message: "An account with this email already exists" }] });
    }

    const password = await bcrypt.hash(b.password, 10);
    const name = text(b.clinicName);

    const { clinic, admin, subscription } = await prisma.$transaction(async (tx) => {
      const clinic = await tx.clinic.create({
        data: {
          name,
          nameAr:  optionalText(b.clinicNameAr),
          slug:    await uniqueSlug(tx, name),
          city,
          address: optionalText(b.address),
          phone:   optionalText(b.clinicPhone),
          email:   optionalText(b.clinicEmail),
          status:  "PENDING",
        },
      });
      const admin = await tx.admin.create({
        data: {
          clinicId:     clinic.id,
          email,
          password,
          firstName:    text(b.firstName),
          lastName:     text(b.lastName),
          isSuperAdmin: false,
        },
      });
      const subscription = await startTrial(tx, {
        clinicId: clinic.id,
        plan,
        billingCycle,
        actor:    { actorType: "ADMIN", actorId: admin.id, actorName: admin.email },
      });
      return { clinic, admin, subscription };
    });

    await recordAudit({
      actorType:  "ADMIN",
      actorId:    admin.id,
      actorName:  admin.email,
      clinicId:   clinic.id,
      action:     "CLINIC_REGISTERED",
      targetType: "Clinic",
      targetId:   clinic.id,
      details:    `${clinic.name} (${clinic.city}) registered with a ${TRIAL_DAYS}-day trial of the ${plan.name} plan`,
    });
    await notifyPlatformAdmins({
      type:     "CLINIC_REGISTERED",
      title:    "New clinic registered",
      message:  `${clinic.name} in ${clinic.city} started a free trial on the ${plan.name} plan. Approve it to list it for patients.`,
      link:     "/admin/clinics",
      clinicId: clinic.id,
    });

    return res.status(201).json({
      success:     true,
      message:     "Clinic registered. Your free trial has started.",
      ...issueAdminSession(admin),
      clinic:      { id: clinic.id, name: clinic.name, slug: clinic.slug, city: clinic.city, status: clinic.status },
      trialEndsAt: subscription.trialEndsAt,
    });
  } catch (err) {
    if (err.code === "P2002") {
      return res.status(409).json({ success: false, message: "An account with this email already exists", errors: [{ field: "email", message: "An account with this email already exists" }] });
    }
    console.error("registerClinic error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// GET /api/clinics/join/:slug — public: the clinic a doctor's join link points
// to. Works for approved clinics and new ones still awaiting approval.
export const getJoinableClinic = async (req, res) => {
  const slug = String(req.params.slug ?? "").toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) {
    return res.status(404).json({ success: false, message: "Clinic not found" });
  }
  try {
    const clinic = await prisma.clinic.findFirst({
      where:  { slug, status: { in: ["ACTIVE", "PENDING"] } },
      select: { id: true, slug: true, name: true, nameAr: true, city: true },
    });
    if (!clinic) return res.status(404).json({ success: false, message: "Clinic not found" });
    return res.status(200).json({ success: true, clinic });
  } catch (err) {
    console.error("getJoinableClinic error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const loadClinicSubscription = (clinicId) =>
  prisma.clinic.findUnique({
    where:  { id: clinicId },
    select: { ...CLINIC_SUMMARY_SELECT, subscription: { include: SUBSCRIPTION_INCLUDE } },
  });

// GET /api/clinic-access — doctors and admins: what their clinic's
// subscription allows right now (drives the dashboard banner).
export const getClinicAccessSummary = async (req, res) => {
  if (req.user.role === "patient") {
    return res.status(403).json({ success: false, message: "Access denied. Clinic staff only." });
  }
  if (req.user.role === "admin" && req.user.isSuperAdmin) {
    return res.status(200).json({ success: true, platformAdmin: true });
  }
  try {
    const clinic = await loadClinicSubscription(req.user.clinicId);
    if (!clinic) return res.status(404).json({ success: false, message: "Clinic not found" });
    const sub = clinic.subscription;
    return res.status(200).json({
      success: true,
      clinic:  { id: clinic.id, name: clinic.name, nameAr: clinic.nameAr, slug: clinic.slug, status: clinic.status },
      plan:    sub ? { code: sub.plan.code, name: sub.plan.name, nameAr: sub.plan.nameAr } : null,
      status:  sub?.status ?? null,
      access:  getClinicAccess(clinic, sub),
    });
  } catch (err) {
    console.error("getClinicAccessSummary error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// The clinic admin's view: subscription, access, seats, plans and history.
const subscriptionPayload = async (clinicId) => {
  const clinic = await loadClinicSubscription(clinicId);
  if (!clinic) return null;
  const [seatsUsed, plans, events] = await Promise.all([
    countSeatsUsed(clinicId),
    listActivePlans(),
    clinic.subscription
      ? prisma.subscriptionEvent.findMany({
          where:   { subscriptionId: clinic.subscription.id },
          orderBy: { createdAt: "desc" },
          take:    30,
          select:  { id: true, type: true, details: true, amountFils: true, paymentMethod: true, createdAt: true },
        })
      : [],
  ]);
  const { subscription: _omit, ...clinicFields } = clinic;
  return {
    clinic:   { ...clinicFields, joinPath: `/doctor/register?clinic=${clinic.slug}` },
    ...describeSubscription(clinic, clinic.subscription, seatsUsed),
    plans,
    events,
    trialDays: TRIAL_DAYS,
  };
};

// A clinic admin only; platform admins manage every clinic under Admin → Clinics.
const clinicAdminOnly = (req, res) => {
  if (req.user.isSuperAdmin || !req.user.clinicId) {
    res.status(400).json({ success: false, message: "Platform admins have no clinic subscription. Use Admin → Clinics." });
    return false;
  }
  return true;
};

// GET /api/admin/subscription
export const getMySubscription = async (req, res) => {
  if (!clinicAdminOnly(req, res)) return;
  try {
    const payload = await subscriptionPayload(req.user.clinicId);
    if (!payload) return res.status(404).json({ success: false, message: "Clinic not found" });
    return res.status(200).json({ success: true, ...payload });
  } catch (err) {
    console.error("getMySubscription error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// PATCH /api/admin/subscription/plan { planCode } — switch plan during a
// running trial (free; the trial end date stays the same).
export const changeTrialPlan = async (req, res) => {
  if (!clinicAdminOnly(req, res)) return;
  const clinicId = req.user.clinicId;
  try {
    const plan = await findActivePlan(req.body?.planCode);
    if (!plan) return res.status(400).json(fieldError("planCode", "Please choose a plan"));

    const clinic = await loadClinicSubscription(clinicId);
    const sub = clinic?.subscription;
    if (!sub) return res.status(404).json({ success: false, message: "Subscription not found" });
    const access = getClinicAccess(clinic, sub);
    if (sub.status !== "TRIALING" || access.stage !== "TRIAL") {
      return res.status(409).json({
        success: false,
        code:    "NOT_IN_TRIAL",
        message: "The plan can only be switched during the free trial. Send an activation request instead.",
      });
    }
    if (sub.planId === plan.id) return res.status(200).json({ success: true, ...(await subscriptionPayload(clinicId)) });

    const used = await countSeatsUsed(clinicId);
    if (limitOf(plan) != null && used > limitOf(plan)) {
      return res.status(409).json(tooManyDoctorsResponse(limitOf(plan), used));
    }

    await prisma.$transaction(async (tx) => {
      const updated = await tx.subscription.update({ where: { id: sub.id }, data: { planId: plan.id, doctorLimit: null } });
      await recordSubscriptionEvent(tx, {
        subscription: updated,
        type:         "PLAN_CHANGED",
        actor:        actorOf(req),
        details:      `Trial plan changed from ${sub.plan.name} to ${plan.name}`,
      });
    });
    await recordAudit({
      ...actorOf(req),
      clinicId,
      action:     "SUBSCRIPTION_PLAN_CHANGED",
      targetType: "Subscription",
      targetId:   sub.id,
      details:    `Trial plan changed from ${sub.plan.name} to ${plan.name}`,
    });
    return res.status(200).json({ success: true, ...(await subscriptionPayload(clinicId)) });
  } catch (err) {
    console.error("changeTrialPlan error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// POST /api/admin/subscription/request { planCode, billingCycle, note } — ask
// to activate, renew or change the plan. A platform admin confirms the payment
// and activates it (Admin → Clinics).
export const requestActivation = async (req, res) => {
  if (!clinicAdminOnly(req, res)) return;
  const clinicId = req.user.clinicId;
  const billingCycle = req.body?.billingCycle || "MONTHLY";
  if (!BILLING_CYCLES.includes(billingCycle)) {
    return res.status(400).json(fieldError("billingCycle", "Billing cycle must be MONTHLY or YEARLY"));
  }
  const note = optionalText(req.body?.note);
  if (note && note.length > 500) return res.status(400).json(fieldError("note", "Note must be 500 characters or fewer"));

  try {
    const plan = await findActivePlan(req.body?.planCode);
    if (!plan) return res.status(400).json(fieldError("planCode", "Please choose a plan"));

    const clinic = await loadClinicSubscription(clinicId);
    const sub = clinic?.subscription;
    if (!sub) return res.status(404).json({ success: false, message: "Subscription not found" });

    const used = await countSeatsUsed(clinicId);
    if (limitOf(plan) != null && used > limitOf(plan)) {
      return res.status(409).json(tooManyDoctorsResponse(limitOf(plan), used));
    }

    const cycleLabel = billingCycle === "YEARLY" ? "yearly" : "monthly";
    await prisma.$transaction(async (tx) => {
      const updated = await tx.subscription.update({
        where: { id: sub.id },
        data:  { requestedPlanId: plan.id, requestedCycle: billingCycle, requestedAt: new Date(), requestNote: note },
      });
      await recordSubscriptionEvent(tx, {
        subscription: updated,
        type:         "REQUESTED",
        actor:        actorOf(req),
        details:      `Requested the ${plan.name} plan, billed ${cycleLabel}${note ? ` — "${note}"` : ""}`,
      });
    });
    await recordAudit({
      ...actorOf(req),
      clinicId,
      action:     "SUBSCRIPTION_REQUESTED",
      targetType: "Subscription",
      targetId:   sub.id,
      details:    `Requested the ${plan.name} plan, billed ${cycleLabel}`,
    });
    await notifyPlatformAdmins({
      type:     "SUBSCRIPTION_REQUESTED",
      title:    "Subscription request",
      message:  `${clinic.name} asked for the ${plan.name} plan, billed ${cycleLabel}. Confirm the payment and activate it.`,
      link:     "/admin/clinics",
      clinicId,
    });
    return res.status(200).json({ success: true, ...(await subscriptionPayload(clinicId)) });
  } catch (err) {
    console.error("requestActivation error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// DELETE /api/admin/subscription/request — withdraw a pending request.
export const withdrawRequest = async (req, res) => {
  if (!clinicAdminOnly(req, res)) return;
  const clinicId = req.user.clinicId;
  try {
    const sub = await prisma.subscription.findUnique({ where: { clinicId }, include: { requestedPlan: true } });
    if (sub?.requestedPlanId) {
      await prisma.$transaction(async (tx) => {
        const updated = await tx.subscription.update({
          where: { id: sub.id },
          data:  { requestedPlanId: null, requestedCycle: null, requestedAt: null, requestNote: null },
        });
        await recordSubscriptionEvent(tx, {
          subscription: updated,
          type:         "REQUEST_WITHDRAWN",
          actor:        actorOf(req),
          details:      `Request for the ${sub.requestedPlan?.name ?? "selected"} plan withdrawn`,
        });
      });
    }
    return res.status(200).json({ success: true, ...(await subscriptionPayload(clinicId)) });
  } catch (err) {
    console.error("withdrawRequest error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

export { isoDay };
