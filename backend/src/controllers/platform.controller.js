import prisma from "../lib/prisma.js";
import { recordAudit } from "../lib/audit.js";
import {
  BILLING_CYCLES,
  PAYMENT_METHODS,
  PLAN_SELECT,
  SEAT_DOCTOR,
  SUBSCRIPTION_INCLUDE,
  addCycle,
  countSeatsUsed,
  describeSubscription,
  effectiveDoctorLimit,
  recordSubscriptionEvent,
  toFils,
} from "../lib/subscription.js";
import { CLINIC_SUMMARY_SELECT, isoDay, notifyClinicAdmins } from "./subscription.controller.js";

// Platform-admin (super-admin) management of plans, clinics and subscriptions.
// Every route here is behind authorizeSuperAdmin.

const actorOf = (req) => ({ actorType: "ADMIN", actorId: req.user?.id ?? null, actorName: req.user?.email ?? null });
const text = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
const has = (body, key) => Object.prototype.hasOwnProperty.call(body ?? {}, key);
const badRequest = (res, errors) => res.status(400).json({ success: false, message: errors[0].message, errors });
const parseId = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const fmtJod = (fils) => (fils == null ? "—" : `${(fils / 1000).toLocaleString("en-US", { maximumFractionDigits: 3 })} JOD`);

// ── Plans ────────────────────────────────────────────────────────────────────

const CODE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LIMIT_MAX = 1000;

const parseLimit = (v) => {
  if (v === null || v === "" || v === undefined) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= LIMIT_MAX ? n : NaN;
};

// Validates plan fields; `partial` for edits. Returns { data, errors }.
const readPlan = (body, { partial }) => {
  const errors = [];
  const data = {};
  const want = (key) => !partial || has(body, key);

  if (!partial) {
    const code = text(body.code).toLowerCase();
    if (!CODE_RE.test(code) || code.length < 2 || code.length > 40) {
      errors.push({ field: "code", message: "Code must be 2–40 lowercase letters, numbers or dashes" });
    }
    data.code = code;
  }
  if (want("name")) {
    const name = text(body.name);
    if (name.length < 2 || name.length > 60) errors.push({ field: "name", message: "Name must be 2–60 characters" });
    data.name = name;
  }
  for (const [key, max] of [["nameAr", 60], ["description", 300], ["descriptionAr", 300]]) {
    if (!want(key)) continue;
    const value = text(body[key]);
    if (value.length > max) errors.push({ field: key, message: `Must be ${max} characters or fewer` });
    data[key] = value || null;
  }
  if (want("maxDoctors")) {
    const limit = parseLimit(body.maxDoctors);
    if (Number.isNaN(limit)) errors.push({ field: "maxDoctors", message: `Doctor limit must be a whole number from 1 to ${LIMIT_MAX}, or empty for a custom limit` });
    data.maxDoctors = limit;
  }
  for (const [key, field] of [["monthlyPrice", "monthlyPriceFils"], ["yearlyPrice", "yearlyPriceFils"]]) {
    if (!want(key)) continue;
    const fils = toFils(body[key]);
    if (Number.isNaN(fils)) errors.push({ field: key, message: "Price must be a positive amount in JOD, or empty for price on request" });
    data[field] = fils;
  }
  if (want("isActive")) data.isActive = body.isActive === undefined ? true : body.isActive === true;
  if (want("sortOrder")) {
    const n = body.sortOrder === undefined || body.sortOrder === "" ? 0 : Number(body.sortOrder);
    if (!Number.isInteger(n) || n < 0 || n > 999) errors.push({ field: "sortOrder", message: "Order must be a whole number from 0 to 999" });
    data.sortOrder = n;
  }
  return { data, errors };
};

const planWithCounts = { ...PLAN_SELECT, createdAt: true, updatedAt: true, _count: { select: { subscriptions: true, requests: true } } };
const withPlanCounts = ({ _count, ...plan }) => ({ ...plan, clinicCount: _count.subscriptions, requestCount: _count.requests });

// GET /api/admin/plans
export const listPlans = async (_req, res) => {
  try {
    const plans = await prisma.plan.findMany({ select: planWithCounts, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
    return res.status(200).json({ success: true, plans: plans.map(withPlanCounts) });
  } catch (err) {
    console.error("listPlans error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// POST /api/admin/plans
export const createPlan = async (req, res) => {
  const { data, errors } = readPlan(req.body ?? {}, { partial: false });
  if (errors.length) return badRequest(res, errors);
  try {
    const plan = await prisma.plan.create({ data, select: planWithCounts });
    await recordAudit({ ...actorOf(req), action: "PLAN_CREATED", targetType: "Plan", targetId: plan.id, details: `Plan "${plan.name}" (${plan.code}) created` });
    return res.status(201).json({ success: true, plan: withPlanCounts(plan) });
  } catch (err) {
    if (err.code === "P2002") {
      return res.status(409).json({ success: false, message: "A plan with this code already exists", errors: [{ field: "code", message: "A plan with this code already exists" }] });
    }
    console.error("createPlan error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// PATCH /api/admin/plans/:id — the code never changes (links and registrations use it).
export const updatePlan = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ success: false, message: "Plan not found" });
  const { data, errors } = readPlan(req.body ?? {}, { partial: true });
  if (errors.length) return badRequest(res, errors);
  try {
    const before = await prisma.plan.findUnique({ where: { id } });
    if (!before) return res.status(404).json({ success: false, message: "Plan not found" });
    const plan = await prisma.plan.update({ where: { id }, data, select: planWithCounts });
    await recordAudit({ ...actorOf(req), action: "PLAN_UPDATED", targetType: "Plan", targetId: id, details: `Plan "${plan.name}" (${plan.code}) updated` });
    return res.status(200).json({ success: true, plan: withPlanCounts(plan) });
  } catch (err) {
    console.error("updatePlan error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// DELETE /api/admin/plans/:id — only a plan no clinic uses or has requested.
export const deletePlan = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ success: false, message: "Plan not found" });
  try {
    const plan = await prisma.plan.findUnique({ where: { id }, select: planWithCounts });
    if (!plan) return res.status(404).json({ success: false, message: "Plan not found" });
    const { clinicCount, requestCount } = withPlanCounts(plan);
    if (clinicCount || requestCount) {
      return res.status(409).json({
        success: false,
        code:    "PLAN_IN_USE",
        message: "Clinics use or have requested this plan. Hide it from new clinics instead.",
        clinicCount,
        requestCount,
      });
    }
    await prisma.plan.delete({ where: { id } });
    await recordAudit({ ...actorOf(req), action: "PLAN_DELETED", targetType: "Plan", targetId: id, details: `Plan "${plan.name}" (${plan.code}) deleted` });
    return res.status(200).json({ success: true });
  } catch (err) {
    if (err.code === "P2003") return res.status(409).json({ success: false, code: "PLAN_IN_USE", message: "Clinics use this plan" });
    console.error("deletePlan error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// ── Clinics and their subscriptions ─────────────────────────────────────────

const CLINIC_ROW_SELECT = {
  ...CLINIC_SUMMARY_SELECT,
  phone:        true,
  email:        true,
  createdAt:    true,
  subscription: { include: SUBSCRIPTION_INCLUDE },
  admins:       { where: { isSuperAdmin: false }, select: { id: true, firstName: true, lastName: true, email: true }, orderBy: { id: "asc" } },
  _count:       { select: { doctors: { where: SEAT_DOCTOR } } },
};

const clinicRow = (clinic, now = new Date()) => {
  const { subscription, _count, ...fields } = clinic;
  return { ...fields, ...describeSubscription(clinic, subscription, _count.doctors, now) };
};

const loadClinicRow = (id) => prisma.clinic.findUnique({ where: { id }, select: CLINIC_ROW_SELECT });

// GET /api/admin/clinics — every clinic with its subscription and seat use.
export const listClinics = async (_req, res) => {
  try {
    const clinics = await prisma.clinic.findMany({ select: CLINIC_ROW_SELECT, orderBy: { createdAt: "desc" } });
    const now = new Date();
    return res.status(200).json({ success: true, clinics: clinics.map((c) => clinicRow(c, now)) });
  } catch (err) {
    console.error("listClinics error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const clinicDetail = async (id) => {
  const clinic = await loadClinicRow(id);
  if (!clinic) return null;
  const events = clinic.subscription
    ? await prisma.subscriptionEvent.findMany({
        where:   { subscriptionId: clinic.subscription.id },
        orderBy: { createdAt: "desc" },
        take:    50,
      })
    : [];
  return { ...clinicRow(clinic), events };
};

// GET /api/admin/clinics/:id — one clinic with its subscription history.
export const getClinic = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ success: false, message: "Clinic not found" });
  try {
    const clinic = await clinicDetail(id);
    if (!clinic) return res.status(404).json({ success: false, message: "Clinic not found" });
    return res.status(200).json({ success: true, clinic });
  } catch (err) {
    console.error("getClinic error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// PATCH /api/admin/clinics/:id/status { status: ACTIVE | SUSPENDED } — approve
// a new clinic, suspend one, or reactivate it.
export const updateClinicStatus = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ success: false, message: "Clinic not found" });
  const status = req.body?.status;
  if (!["ACTIVE", "SUSPENDED"].includes(status)) {
    return badRequest(res, [{ field: "status", message: "Status must be ACTIVE or SUSPENDED" }]);
  }
  try {
    const clinic = await prisma.clinic.findUnique({ where: { id }, include: { subscription: true } });
    if (!clinic) return res.status(404).json({ success: false, message: "Clinic not found" });
    if (clinic.status === status) return res.status(200).json({ success: true, clinic: await clinicDetail(id) });

    const type =
      status === "SUSPENDED" ? "CLINIC_SUSPENDED" : clinic.status === "PENDING" ? "CLINIC_APPROVED" : "CLINIC_REACTIVATED";
    const verb = { CLINIC_SUSPENDED: "suspended", CLINIC_APPROVED: "approved", CLINIC_REACTIVATED: "reactivated" }[type];

    await prisma.$transaction(async (tx) => {
      await tx.clinic.update({ where: { id }, data: { status } });
      if (clinic.subscription) {
        await recordSubscriptionEvent(tx, { subscription: clinic.subscription, type, actor: actorOf(req), details: `Clinic ${verb}` });
      }
    });
    await recordAudit({ ...actorOf(req), clinicId: id, action: type, targetType: "Clinic", targetId: id, details: `${clinic.name} was ${verb}` });
    await notifyClinicAdmins(id, {
      type,
      title:   `Clinic ${verb}`,
      message:
        type === "CLINIC_APPROVED"
          ? `${clinic.name} has been approved. Patients can now find and book your doctors.`
          : type === "CLINIC_SUSPENDED"
            ? `${clinic.name} has been suspended by Dar Al Shifa. Please contact support.`
            : `${clinic.name} has been reactivated.`,
      link:    "/admin/dashboard",
    });
    return res.status(200).json({ success: true, clinic: await clinicDetail(id) });
  } catch (err) {
    console.error("updateClinicStatus error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

const parseDate = (v) => {
  if (v === null || v === "") return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? NaN : d;
};

// PATCH /api/admin/clinics/:id/subscription — change the plan, the custom
// doctor limit, the billing cycle, or the trial / period end dates.
// Body (all optional): { planCode, doctorLimit (null = plan limit), billingCycle,
// trialEndsAt, currentPeriodEnd (null = no end date) }
export const updateSubscription = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ success: false, message: "Clinic not found" });
  const body = req.body ?? {};
  const errors = [];
  const data = {};
  const changes = [];

  try {
    const sub = await prisma.subscription.findUnique({ where: { clinicId: id }, include: { plan: true } });
    if (!sub) return res.status(404).json({ success: false, message: "This clinic has no subscription yet. Activate one instead." });

    if (has(body, "planCode")) {
      const plan = await prisma.plan.findUnique({ where: { code: text(body.planCode).toLowerCase() } });
      if (!plan) errors.push({ field: "planCode", message: "Unknown plan" });
      else if (plan.id !== sub.planId) {
        data.planId = plan.id;
        changes.push(`plan ${sub.plan.name} → ${plan.name}`);
      }
    }
    if (has(body, "doctorLimit")) {
      const limit = parseLimit(body.doctorLimit);
      if (Number.isNaN(limit)) errors.push({ field: "doctorLimit", message: `Doctor limit must be a whole number from 1 to ${LIMIT_MAX}, or empty to use the plan's limit` });
      else if (limit !== sub.doctorLimit) {
        data.doctorLimit = limit;
        changes.push(`doctor limit ${sub.doctorLimit ?? "plan default"} → ${limit ?? "plan default"}`);
      }
    }
    if (has(body, "billingCycle")) {
      if (!BILLING_CYCLES.includes(body.billingCycle)) errors.push({ field: "billingCycle", message: "Billing cycle must be MONTHLY or YEARLY" });
      else if (body.billingCycle !== sub.billingCycle) {
        data.billingCycle = body.billingCycle;
        changes.push(`billing ${sub.billingCycle.toLowerCase()} → ${body.billingCycle.toLowerCase()}`);
      }
    }
    if (has(body, "trialEndsAt")) {
      const d = parseDate(body.trialEndsAt);
      if (d === null || Number.isNaN(d)) errors.push({ field: "trialEndsAt", message: "Trial end must be a valid date" });
      else if (sub.status !== "TRIALING") errors.push({ field: "trialEndsAt", message: "This clinic is not on a trial" });
      else {
        data.trialEndsAt = d;
        changes.push(`trial ends ${isoDay(sub.trialEndsAt)} → ${isoDay(d)}`);
      }
    }
    if (has(body, "currentPeriodEnd")) {
      const d = parseDate(body.currentPeriodEnd);
      if (Number.isNaN(d)) errors.push({ field: "currentPeriodEnd", message: "Period end must be a valid date, or empty for no end date" });
      else if (sub.status !== "ACTIVE") errors.push({ field: "currentPeriodEnd", message: "Activate the subscription before setting a period end" });
      else {
        data.currentPeriodEnd = d;
        changes.push(`period ends ${isoDay(sub.currentPeriodEnd)} → ${isoDay(d)}`);
      }
    }
    if (errors.length) return badRequest(res, errors);
    if (!changes.length) return res.status(200).json({ success: true, clinic: await clinicDetail(id) });

    const details = `Changed ${changes.join(", ")}`;
    await prisma.$transaction(async (tx) => {
      const updated = await tx.subscription.update({ where: { id: sub.id }, data });
      await recordSubscriptionEvent(tx, { subscription: updated, type: "UPDATED", actor: actorOf(req), details });
    });
    await recordAudit({ ...actorOf(req), clinicId: id, action: "SUBSCRIPTION_UPDATED", targetType: "Subscription", targetId: sub.id, details });

    const clinic = await clinicDetail(id);
    const overLimit = clinic.seats.limit != null && clinic.seats.used > clinic.seats.limit;
    return res.status(200).json({ success: true, clinic, overLimit });
  } catch (err) {
    console.error("updateSubscription error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};

// POST /api/admin/clinics/:id/subscription/activate — record a payment and
// start (or extend) a paid period.
// Body: { planCode?, billingCycle?, doctorLimit?, amount? (JOD), paymentMethod?, paymentRef? }
// Plan and cycle default to the clinic's request, else its current ones. A
// renewal before the period ends extends it from the current end date.
export const activateSubscription = async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(404).json({ success: false, message: "Clinic not found" });
  const body = req.body ?? {};
  const errors = [];

  try {
    const clinic = await prisma.clinic.findUnique({ where: { id }, include: { subscription: { include: SUBSCRIPTION_INCLUDE } } });
    if (!clinic) return res.status(404).json({ success: false, message: "Clinic not found" });
    const sub = clinic.subscription;

    const code = text(body.planCode).toLowerCase() || sub?.requestedPlan?.code || sub?.plan?.code;
    const plan = code ? await prisma.plan.findUnique({ where: { code } }) : null;
    if (!plan) errors.push({ field: "planCode", message: "Please choose a plan" });

    const billingCycle = body.billingCycle || sub?.requestedCycle || sub?.billingCycle || "MONTHLY";
    if (!BILLING_CYCLES.includes(billingCycle)) errors.push({ field: "billingCycle", message: "Billing cycle must be MONTHLY or YEARLY" });

    let doctorLimit;
    if (has(body, "doctorLimit")) {
      doctorLimit = parseLimit(body.doctorLimit);
      if (Number.isNaN(doctorLimit)) errors.push({ field: "doctorLimit", message: `Doctor limit must be a whole number from 1 to ${LIMIT_MAX}, or empty to use the plan's limit` });
    } else {
      // Keep a custom limit only on plans that have no fixed limit.
      doctorLimit = plan?.maxDoctors == null ? (sub?.doctorLimit ?? null) : null;
    }

    const amountFils = toFils(body.amount);
    if (Number.isNaN(amountFils)) errors.push({ field: "amount", message: "Amount must be a positive number in JOD" });
    const paymentMethod = body.paymentMethod || null;
    if (paymentMethod && !PAYMENT_METHODS.includes(paymentMethod)) errors.push({ field: "paymentMethod", message: "Unknown payment method" });
    const paymentRef = text(body.paymentRef) || null;
    if (paymentRef && paymentRef.length > 100) errors.push({ field: "paymentRef", message: "Reference must be 100 characters or fewer" });
    if (errors.length) return badRequest(res, errors);

    const now = new Date();
    const renewing = sub?.status === "ACTIVE" && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > now;
    // Paying during the free trial keeps the trial days left: the paid period starts when the trial ends.
    const trialLeft = sub?.status === "TRIALING" && sub.trialEndsAt && new Date(sub.trialEndsAt) > now;
    const start = renewing ? new Date(sub.currentPeriodEnd) : trialLeft ? new Date(sub.trialEndsAt) : now;
    const end = addCycle(start, billingCycle);
    const type = sub?.status === "ACTIVE" ? "RENEWED" : "ACTIVATED";

    const data = {
      planId:             plan.id,
      status:             "ACTIVE",
      billingCycle,
      doctorLimit,
      currentPeriodStart: start,
      currentPeriodEnd:   end,
      requestedPlanId:    null,
      requestedCycle:     null,
      requestedAt:        null,
      requestNote:        null,
    };
    const cycleLabel = billingCycle === "YEARLY" ? "yearly" : "monthly";
    const details =
      `${plan.name} plan ${type === "RENEWED" ? "renewed" : "activated"}, billed ${cycleLabel}, ` +
      (start > now ? `from ${isoDay(start)} ` : "") + `until ${isoDay(end)}` +
      (amountFils != null ? ` — paid ${fmtJod(amountFils)}` : "") +
      (paymentRef ? ` (ref ${paymentRef})` : "");

    const saved = await prisma.$transaction(async (tx) => {
      const row = sub
        ? await tx.subscription.update({ where: { id: sub.id }, data })
        : await tx.subscription.create({ data: { clinicId: id, ...data } });
      await recordSubscriptionEvent(tx, { subscription: row, type, actor: actorOf(req), details, amountFils, paymentMethod, paymentRef });
      return row;
    });
    await recordAudit({
      ...actorOf(req),
      clinicId:   id,
      action:     type === "RENEWED" ? "SUBSCRIPTION_RENEWED" : "SUBSCRIPTION_ACTIVATED",
      targetType: "Subscription",
      targetId:   saved.id,
      details,
    });
    await notifyClinicAdmins(id, {
      type:    `SUBSCRIPTION_${type}`,
      title:   type === "RENEWED" ? "Subscription renewed" : "Subscription activated",
      message: `Your ${plan.name} plan is active until ${isoDay(end)}.`,
    });

    const detail = await clinicDetail(id);
    const limit = effectiveDoctorLimit({ doctorLimit, plan });
    const used = await countSeatsUsed(id);
    return res.status(200).json({ success: true, clinic: detail, overLimit: limit != null && used > limit });
  } catch (err) {
    console.error("activateSubscription error:", err);
    return res.status(500).json({ success: false, message: "Server error" });
  }
};
