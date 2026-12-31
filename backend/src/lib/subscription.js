import prisma from "./prisma.js";

// ── Clinic subscriptions ─────────────────────────────────────────────────────
// Every clinic has one Subscription: a plan, a doctor limit and dates. What a
// clinic may do is worked out from those dates whenever it is needed
// (getClinicAccess), so a subscription expires on time even if no scheduled
// job runs.
//
//   TRIAL      trial running                        full access, listed
//   ACTIVE     paid period running (or no end date)  full access, listed
//   GRACE      paid period ended ≤ GRACE_DAYS ago    full access, listed, warning
//   EXPIRED    after grace / trial, until LAPSE_DAYS  read-only, hidden, no new bookings
//   LAPSED     LAPSE_DAYS after the end              staff blocked except Subscription
//
// A clinic SUSPENDED by a platform admin is blocked whatever its dates say; a
// PENDING clinic (newly registered, not yet approved) works normally but is not
// listed or bookable.

export const TRIAL_DAYS = 14;
export const GRACE_DAYS = 7;
export const LAPSE_DAYS = 30;

export const BILLING_CYCLES = ["MONTHLY", "YEARLY"];
export const PAYMENT_METHODS = ["BANK_TRANSFER", "CLIQ", "CASH", "CARD", "OTHER"];
export const CLINIC_STATUSES = ["PENDING", "ACTIVE", "SUSPENDED"];

const DAY_MS = 24 * 60 * 60 * 1000;
export const addDays = (date, days) => new Date(new Date(date).getTime() + days * DAY_MS);

export const addCycle = (date, cycle) => {
  const d = new Date(date);
  if (cycle === "YEARLY") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
};

const daysUntil = (date, now) => Math.ceil((new Date(date).getTime() - now.getTime()) / DAY_MS);

// The doctor limit that applies: a per-clinic override, else the plan's.
// null means no limit.
export const effectiveDoctorLimit = (subscription) => {
  if (!subscription) return 0;
  if (subscription.doctorLimit != null) return subscription.doctorLimit;
  return subscription.plan?.maxDoctors ?? null;
};

// Doctors that use a seat: approved accounts that have not been deleted.
export const SEAT_DOCTOR = { status: "APPROVED" };
export const countSeatsUsed = (clinicId, db = prisma) =>
  db.doctor.count({ where: { clinicId, ...SEAT_DOCTOR } });

// When the subscription's current term ends: the trial end while trialling,
// the paid period end otherwise (null = no end date).
export const termEnd = (subscription) =>
  subscription?.status === "TRIALING" ? subscription.trialEndsAt : subscription?.currentPeriodEnd;

/**
 * What a clinic may do right now.
 * @returns {{ stage, access: 'FULL'|'READ_ONLY'|'BLOCKED', listed: boolean, reason,
 *            endsAt, daysLeft, graceEndsAt, lapsesAt, clinicStatus }}
 */
export function getClinicAccess(clinic, subscription, now = new Date()) {
  const clinicStatus = clinic?.status ?? "ACTIVE";
  const base = { clinicStatus, endsAt: null, daysLeft: null, graceEndsAt: null, lapsesAt: null };

  let result;
  if (!subscription) {
    result = { ...base, stage: "NONE", access: "READ_ONLY", reason: "NO_SUBSCRIPTION" };
  } else {
    const trial = subscription.status === "TRIALING";
    const end = termEnd(subscription);
    if (!end) {
      result = { ...base, stage: trial ? "TRIAL" : "ACTIVE", access: "FULL", reason: trial ? "TRIAL" : "ACTIVE" };
    } else {
      const endsAt = new Date(end);
      // A trial has no grace period: it goes read-only the moment it ends.
      const graceEndsAt = trial ? endsAt : addDays(endsAt, GRACE_DAYS);
      const lapsesAt = addDays(endsAt, LAPSE_DAYS);
      const dates = { ...base, endsAt, graceEndsAt, lapsesAt, daysLeft: Math.max(0, daysUntil(endsAt, now)) };
      if (now < endsAt) {
        result = { ...dates, stage: trial ? "TRIAL" : "ACTIVE", access: "FULL", reason: trial ? "TRIAL" : "ACTIVE" };
      } else if (now < graceEndsAt) {
        result = { ...dates, stage: "GRACE", access: "FULL", reason: "GRACE" };
      } else if (now < lapsesAt) {
        result = { ...dates, stage: "EXPIRED", access: "READ_ONLY", reason: trial ? "TRIAL_ENDED" : "EXPIRED" };
      } else {
        result = { ...dates, stage: "LAPSED", access: "BLOCKED", reason: "LAPSED" };
      }
    }
  }

  if (clinicStatus === "SUSPENDED") {
    result = { ...result, access: "BLOCKED", reason: "CLINIC_SUSPENDED" };
  }
  const subscriptionListed = ["TRIAL", "ACTIVE", "GRACE"].includes(result.stage);
  return { ...result, listed: clinicStatus === "ACTIVE" && subscriptionListed && result.access !== "BLOCKED" };
}

// Prisma `where` for clinics patients can see and book right now. Mirrors
// getClinicAccess(...).listed so lists and the booking check agree.
export const bookableClinicWhere = (now = new Date()) => ({
  status: "ACTIVE",
  subscription: {
    is: {
      OR: [
        { status: "TRIALING", trialEndsAt: { gt: now } },
        { status: "ACTIVE", currentPeriodEnd: null },
        { status: "ACTIVE", currentPeriodEnd: { gt: addDays(now, -GRACE_DAYS) } },
      ],
    },
  },
});

// Fields of a plan that anyone may see.
export const PLAN_SELECT = {
  id:               true,
  code:             true,
  name:             true,
  nameAr:           true,
  description:      true,
  descriptionAr:    true,
  maxDoctors:       true,
  monthlyPriceFils: true,
  yearlyPriceFils:  true,
  isActive:         true,
  sortOrder:        true,
};

export const SUBSCRIPTION_INCLUDE = {
  plan:          { select: PLAN_SELECT },
  requestedPlan: { select: PLAN_SELECT },
};

// The subscription as the API returns it, with the access summary and seat use.
export const describeSubscription = (clinic, subscription, seatsUsed, now = new Date()) => {
  const limit = subscription ? effectiveDoctorLimit(subscription) : 0;
  return {
    subscription: subscription
      ? {
          id:                 subscription.id,
          status:             subscription.status,
          billingCycle:       subscription.billingCycle,
          plan:               subscription.plan,
          doctorLimit:        subscription.doctorLimit,
          trialEndsAt:        subscription.trialEndsAt,
          currentPeriodStart: subscription.currentPeriodStart,
          currentPeriodEnd:   subscription.currentPeriodEnd,
          request: subscription.requestedPlanId
            ? {
                plan:         subscription.requestedPlan,
                billingCycle: subscription.requestedCycle,
                requestedAt:  subscription.requestedAt,
                note:         subscription.requestNote,
              }
            : null,
        }
      : null,
    access: getClinicAccess(clinic, subscription, now),
    seats:  { used: seatsUsed, limit, available: limit == null ? null : Math.max(0, limit - seatsUsed) },
  };
};

// Records one entry in a subscription's history. Runs inside the caller's
// transaction when given one.
export const recordSubscriptionEvent = (db, { subscription, type, actor, details, amountFils, paymentMethod, paymentRef }) =>
  db.subscriptionEvent.create({
    data: {
      subscriptionId: subscription.id,
      clinicId:       subscription.clinicId,
      type,
      actorType:      actor?.actorType ?? "SYSTEM",
      actorId:        actor?.actorId ?? null,
      actorName:      actor?.actorName ?? null,
      details:        details ?? null,
      amountFils:     amountFils ?? null,
      paymentMethod:  paymentMethod ?? null,
      paymentRef:     paymentRef ?? null,
    },
  });

// Starts a 14-day trial on a plan for a new clinic (inside a transaction).
export const startTrial = async (db, { clinicId, plan, billingCycle = "MONTHLY", actor, now = new Date() }) => {
  const subscription = await db.subscription.create({
    data: {
      clinicId,
      planId:       plan.id,
      status:       "TRIALING",
      billingCycle,
      trialEndsAt:  addDays(now, TRIAL_DAYS),
    },
  });
  await recordSubscriptionEvent(db, {
    subscription,
    type:    "TRIAL_STARTED",
    actor,
    details: `${TRIAL_DAYS}-day free trial started on the ${plan.name} plan`,
  });
  return subscription;
};

// Response for an action that would exceed the clinic's doctor limit.
export const seatLimitResponse = (limit, used) => ({
  success: false,
  code:    "SEAT_LIMIT",
  message: `Your plan allows ${limit} active doctor${limit === 1 ? "" : "s"} and ${used} ${used === 1 ? "is" : "are"} already active. Upgrade the plan or suspend a doctor first.`,
  limit,
  used,
});

// Is there room for one more active doctor in this clinic? Returns null when
// there is, or the 409 response body when the limit is reached.
export const checkSeatAvailable = async (clinicId, db = prisma) => {
  const subscription = await db.subscription.findUnique({ where: { clinicId }, include: { plan: true } });
  if (!subscription) return null; // clinics without a subscription are already read-only
  const limit = effectiveDoctorLimit(subscription);
  if (limit == null) return null;
  const used = await countSeatsUsed(clinicId, db);
  return used >= limit ? seatLimitResponse(limit, used) : null;
};

// JOD amounts arrive as numbers or strings with up to 3 decimals; stored as fils.
export const toFils = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return NaN;
  return Math.round(n * 1000);
};

// For seeds and clinics created outside registration: give a clinic without a
// subscription the same one existing clinics got when subscriptions were added
// (Enterprise, active, no doctor limit, no end date). Leaves existing ones alone.
export const ensureClinicSubscription = async (db, clinicId) => {
  const existing = await db.subscription.findUnique({ where: { clinicId } });
  if (existing) return existing;
  const plan = await db.plan.findUnique({ where: { code: "enterprise" } });
  if (!plan) throw new Error("Plan 'enterprise' not found. Run the database migrations first.");
  const subscription = await db.subscription.create({
    data: { clinicId, planId: plan.id, status: "ACTIVE", billingCycle: "YEARLY", currentPeriodStart: new Date() },
  });
  await recordSubscriptionEvent(db, { subscription, type: "ACTIVATED", details: "Enterprise plan with no doctor limit and no end date" });
  return subscription;
};
