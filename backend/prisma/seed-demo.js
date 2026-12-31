// Development-only demo seed: 3 clinics (tenants), one admin and 3–5 doctors per
// clinic, 4 patients, appointments with clinic payments, and patient reviews.
//
//   npm run seed:demo          (from backend/)
//
// Safe to re-run: it resets only demo-owned rows (everything inside the three demo
// clinics plus the demo patients' records) and leaves all other data untouched.
// Logins for every demo account are written to prisma/DEMO_ACCOUNTS.md.
import "dotenv/config";
import { writeFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import prisma from "../src/lib/prisma.js";
import { normaliseCity } from "../src/lib/jordanCities.js";
import { ensureSpecialties, seedSpecialtiesIfEmpty } from "../src/lib/specialties.js";
import { dayOfWeekUTC, generateSlots, slotToMinutes } from "../src/lib/slots.js";
import { CLINIC_PAYMENT } from "../src/lib/noShows.js";
import {
  DEMO_APPOINTMENTS, DEMO_CLINICS, DEMO_PASSWORDS, DEMO_PATIENTS, DEMO_REVIEWS,
  adminEmail, demoPhone, doctorEmail, patientEmail,
} from "./demo/demoData.js";

const DOCS_PATH = new URL("./DEMO_ACCOUNTS.md", import.meta.url);

// ---------- safety ----------
function assertDevDatabase() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo data: NODE_ENV is production.");
  }
  let host = "";
  try { host = new URL(process.env.DATABASE_URL).hostname; } catch { /* reported below */ }
  const isLocal = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
  if (!isLocal && process.env.DEMO_SEED_ALLOW_REMOTE !== "1") {
    throw new Error(
      `Refusing to seed demo data into a non-local database (${host || "unknown host"}). ` +
      "Set DEMO_SEED_ALLOW_REMOTE=1 only for a development database you own."
    );
  }
}

// ---------- dates (appointments are stored as UTC midnight of the booked local day) ----------
const todayYmd = () => new Date().toLocaleDateString("en-CA");
const addDays = (ymd, n) => {
  const d = new Date(`${ymd}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const toLocalDateTime = (ymd, slot) => {
  const mins = slotToMinutes(slot);
  const hh = String(Math.floor(mins / 60)).padStart(2, "0");
  const mm = String(mins % 60).padStart(2, "0");
  return new Date(`${ymd}T${hh}:${mm}:00`);
};
const DAY_MS = 24 * 60 * 60 * 1000;

// Move `offset` days from today, then further from today until the doctor works that day.
function workingDay(doctor, offset) {
  const days = new Set(doctor.schedule.flatMap((s) => s.days));
  const step = offset < 0 ? -1 : 1;
  let ymd = addDays(todayYmd(), offset);
  while (!days.has(dayOfWeekUTC(ymd))) ymd = addDays(ymd, step);
  return ymd;
}

function slotsOn(doctor, ymd) {
  const weekday = dayOfWeekUTC(ymd);
  return doctor.schedule
    .filter((s) => s.days.includes(weekday))
    .flatMap((s) => generateSlots(s.start, s.end, doctor.appointmentDuration));
}

// ---------- seed ----------
async function seed() {
  assertDevDatabase();
  for (const c of DEMO_CLINICS) {
    if (normaliseCity(c.profile?.city) !== c.profile?.city) {
      throw new Error(`Demo clinic ${c.slug} needs a city from src/lib/jordanCities.js (got "${c.profile?.city}")`);
    }
  }

  const doctorDefs = new Map();   // key -> { def, clinic }
  for (const clinic of DEMO_CLINICS) for (const d of clinic.doctors) doctorDefs.set(d.key, { def: d, clinic });

  // Demo doctors need their specialities in the list (an admin may have removed one).
  await seedSpecialtiesIfEmpty(prisma);
  await ensureSpecialties([...doctorDefs.values()].map(({ def }) => def.specialisation), prisma);
  const patientDefs = new Map(DEMO_PATIENTS.map((p) => [p.key, p]));

  // Password hashes are computed up front; bcrypt is too slow to run inside the transaction.
  const hash = (pw) => bcrypt.hash(pw, 10);
  const adminHashes   = await Promise.all(DEMO_CLINICS.map(() => hash(DEMO_PASSWORDS.admin)));
  const doctorHashes  = new Map(await Promise.all([...doctorDefs.keys()].map(async (k) => [k, await hash(DEMO_PASSWORDS.doctor)])));
  const patientHashes = new Map(await Promise.all(DEMO_PATIENTS.map(async (p) => [p.key, await hash(DEMO_PASSWORDS.patient)])));

  return prisma.$transaction(async (tx) => {
    // 1. Clinics (tenants)
    const clinicIdBySlug = new Map();
    for (const c of DEMO_CLINICS) {
      const row = await tx.clinic.upsert({
        where: { slug: c.slug },
        update: { name: c.name, status: "ACTIVE", ...c.profile },
        create: { name: c.name, slug: c.slug, status: "ACTIVE", ...c.profile },
      });
      clinicIdBySlug.set(c.slug, row.id);
    }
    const clinicIds = [...clinicIdBySlug.values()];

    // 2. Reset demo-owned records from any previous run
    const existingPatients = await tx.patient.findMany({ where: { email: { in: DEMO_PATIENTS.map(patientEmail) } }, select: { id: true } });
    const existingDoctors  = await tx.doctor.findMany({
      where: { email: { in: [...doctorDefs.values()].map(({ def, clinic }) => doctorEmail(clinic, def)) } },
      select: { id: true },
    });
    const patientIds = existingPatients.map((p) => p.id);
    const doctorIds  = existingDoctors.map((d) => d.id);
    const owned = { OR: [{ clinicId: { in: clinicIds } }, { patientId: { in: patientIds } }] };
    await tx.payment.deleteMany({ where: owned });
    await tx.review.deleteMany({ where: owned });
    await tx.appointment.deleteMany({ where: owned });
    await tx.notification.deleteMany({ where: { OR: [{ clinicId: { in: clinicIds } }, { userType: "PATIENT", userId: { in: patientIds } }] } });
    await tx.auditLog.deleteMany({ where: { clinicId: { in: clinicIds } } });
    await tx.availability.deleteMany({ where: { doctorId: { in: doctorIds } } });
    await tx.blockedSlot.deleteMany({ where: { doctorId: { in: doctorIds } } });

    // 3. Clinic admins (one per clinic, locked to it)
    for (const [i, c] of DEMO_CLINICS.entries()) {
      const data = { clinicId: clinicIdBySlug.get(c.slug), isSuperAdmin: false, firstName: c.admin.firstName, lastName: c.admin.lastName, password: adminHashes[i] };
      await tx.admin.upsert({ where: { email: adminEmail(c) }, update: data, create: { email: adminEmail(c), ...data } });
    }

    // 3b. Subscriptions: reset each demo clinic's plan, dates and history
    const plans = new Map((await tx.plan.findMany()).map((p) => [p.code, p]));
    const daysFromNow = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);
    for (const c of DEMO_CLINICS) {
      const def = c.subscription;
      const plan = plans.get(def.plan);
      if (!plan) throw new Error(`Plan '${def.plan}' not found. Run the database migrations first.`);
      const clinicId = clinicIdBySlug.get(c.slug);
      await tx.subscription.deleteMany({ where: { clinicId } }); // history goes with it
      const trial = def.status === "TRIALING";
      const requested = def.request ? plans.get(def.request.plan) : null;
      const sub = await tx.subscription.create({
        data: {
          clinicId,
          planId:             plan.id,
          status:             def.status,
          billingCycle:       def.billingCycle,
          doctorLimit:        def.doctorLimit ?? null,
          trialEndsAt:        trial ? daysFromNow(def.trialEndsInDays) : daysFromNow(-def.startedDaysAgo + 14),
          currentPeriodStart: trial ? null : daysFromNow(-def.periodStartDaysAgo),
          currentPeriodEnd:   trial ? null : daysFromNow(def.periodEndsInDays),
          requestedPlanId:    requested?.id ?? null,
          requestedCycle:     def.request?.billingCycle ?? null,
          requestedAt:        def.request ? daysFromNow(-def.request.daysAgo) : null,
          requestNote:        def.request?.note ?? null,
          createdAt:          daysFromNow(-def.startedDaysAgo),
        },
      });
      const event = (type, daysAgo, details, extra = {}) => tx.subscriptionEvent.create({
        data: { subscriptionId: sub.id, clinicId, type, actorType: "ADMIN", actorName: adminEmail(c), details, createdAt: daysFromNow(-daysAgo), ...extra },
      });
      await event("TRIAL_STARTED", def.startedDaysAgo, `14-day free trial started on the ${plan.name} plan`);
      if (!trial) {
        const p = def.payment;
        await tx.subscriptionEvent.create({
          data: {
            subscriptionId: sub.id, clinicId, type: "ACTIVATED", actorType: "ADMIN", actorName: "admin@dams.com",
            details: `${plan.name} plan activated, billed ${def.billingCycle.toLowerCase()} — paid ${p.amount} JOD (ref ${p.ref})`,
            amountFils: p.amount * 1000, paymentMethod: p.method, paymentRef: p.ref, createdAt: daysFromNow(-def.periodStartDaysAgo),
          },
        });
      }
      if (def.request) {
        await event("REQUESTED", def.request.daysAgo,
          `Requested the ${requested.name} plan, billed ${def.request.billingCycle.toLowerCase()} — "${def.request.note}"`);
      }
    }

    // 4. Doctors, approved and with a weekly schedule
    const doctorRow = new Map();
    let phoneSeq = 100;
    for (const [key, { def, clinic }] of doctorDefs) {
      const email = doctorEmail(clinic, def);
      const data = {
        clinicId: clinicIdBySlug.get(clinic.slug),
        firstName: def.firstName, lastName: def.lastName, phone: demoPhone(phoneSeq++),
        specialisation: def.specialisation, bio: def.bio, qualifications: def.qualifications,
        experience: def.experience, consultationFee: def.consultationFee, appointmentDuration: def.appointmentDuration,
        profilePhoto: null, status: "APPROVED", profileStatus: "APPROVED", deletedAt: null,
        password: doctorHashes.get(key),
      };
      const row = await tx.doctor.upsert({ where: { email }, update: data, create: { email, ...data } });
      doctorRow.set(key, row);
      await tx.availability.createMany({
        data: def.schedule.flatMap((s) => s.days.map((day) => ({ doctorId: row.id, day, startTime: s.start, endTime: s.end }))),
      });
    }

    // 5. Patients (global accounts)
    const patientRow = new Map();
    for (const p of DEMO_PATIENTS) {
      const email = patientEmail(p);
      const data = {
        firstName: p.firstName, lastName: p.lastName, phone: demoPhone(phoneSeq++), address: p.address,
        dateOfBirth: new Date(`${p.dateOfBirth}T00:00:00.000Z`), status: "ACTIVE", deletedAt: null,
        password: patientHashes.get(p.key),
      };
      patientRow.set(p.key, await tx.patient.upsert({ where: { email }, update: data, create: { email, ...data } }));
    }

    // 6. Appointments (+ the clinic payment recorded when a visit is completed)
    const taken = new Set();
    const completed = new Map(); // "P1:A1" -> visit date
    let paymentCount = 0;
    for (const a of DEMO_APPOINTMENTS) {
      const { def } = doctorDefs.get(a.doctor);
      const doctor = doctorRow.get(a.doctor);
      const patient = patientRow.get(a.patient);
      const ymd = workingDay(def, a.day);
      const slots = slotsOn(def, ymd);
      let i = a.slot % slots.length;
      while (taken.has(`${doctor.id}|${ymd}|${slots[i]}`)) i = (i + 1) % slots.length;
      const time = slots[i];
      taken.add(`${doctor.id}|${ymd}|${time}`);

      const start = toLocalDateTime(ymd, time);
      const appt = await tx.appointment.create({
        data: {
          clinicId: doctor.clinicId, patientId: patient.id, doctorId: doctor.id,
          date: new Date(`${ymd}T00:00:00.000Z`), time, status: a.status,
          reason: a.reason, notes: a.notes ?? null, rejectionReason: a.rejectionReason ?? null,
          // Marked as reminded so the reminder job never emails these fictional addresses.
          reminderSent: true,
          createdAt: new Date(Math.min(Date.now() - 2 * DAY_MS, start.getTime() - 6 * DAY_MS)),
        },
      });

      if (a.status === "COMPLETED") {
        const fee = Number(doctor.consultationFee) || 0;
        await tx.payment.create({
          data: {
            clinicId: doctor.clinicId, appointmentId: appt.id, patientId: patient.id,
            amount: fee, serviceFee: 0, total: fee, cardName: CLINIC_PAYMENT, cardLast4: a.pay,
            status: "SUCCESS", paidAt: new Date(start.getTime() + def.appointmentDuration * 60 * 1000),
          },
        });
        paymentCount++;
        completed.set(`${a.patient}:${a.doctor}`, start);
      }
    }

    // 7. Reviews, only where the patient completed a visit with that doctor
    for (const r of DEMO_REVIEWS) {
      const visit = completed.get(`${r.patient}:${r.doctor}`);
      if (!visit) throw new Error(`Review ${r.patient} -> ${r.doctor} has no completed visit to back it.`);
      const doctor = doctorRow.get(r.doctor);
      const at = new Date(Math.min(Date.now() - 60 * 60 * 1000, visit.getTime() + r.daysAfter * DAY_MS));
      await tx.review.create({
        data: {
          clinicId: doctor.clinicId, doctorId: doctor.id, patientId: patientRow.get(r.patient).id,
          rating: r.rating, comment: r.comment, createdAt: at, updatedAt: at,
        },
      });
    }

    return {
      clinics: DEMO_CLINICS.length, admins: DEMO_CLINICS.length, doctors: doctorRow.size, patients: patientRow.size,
      appointments: DEMO_APPOINTMENTS.length, payments: paymentCount, reviews: DEMO_REVIEWS.length,
    };
  }, { timeout: 60_000, maxWait: 10_000 });
}

// ---------- accounts table ----------
function writeAccountsDoc() {
  const rows = (cells) => `| ${cells.join(" | ")} |`;
  const lines = [
    "# Demo accounts (development only)",
    "",
    "Generated by `npm run seed:demo` from `prisma/demo/demoData.js`. All people are fictional and the `.test`",
    "email domains can never receive mail. These credentials are for local development and demos only:",
    "never load this data into a production database.",
    "",
    "Sign in at `http://localhost:5173/login` (choose Patient or Doctor) and `http://localhost:5173/admin/login` (admins).",
    "",
    "## Clinic pages (public)",
    "",
    "Patients browse every clinic at `http://localhost:5173/clinics`; each clinic has its own page:",
    "",
    rows(["Clinic", "City", "Page"]),
    rows(["---", "---", "---"]),
    ...DEMO_CLINICS.map((c) => rows([c.name, c.profile?.city ?? "", `http://localhost:5173/clinics/${c.slug}`])),
    "",
    "## Subscriptions (relative to the day the seed ran)",
    "",
    rows(["Clinic", "Plan", "State"]),
    rows(["---", "---", "---"]),
    ...DEMO_CLINICS.map((c) => {
      const s = c.subscription;
      const plan = s.plan.charAt(0).toUpperCase() + s.plan.slice(1);
      const state = s.status === "TRIALING"
        ? `Free trial, ends in ${s.trialEndsInDays} days; asked to pay ${s.request?.billingCycle.toLowerCase() ?? ""}`.trim()
        : `Paid ${s.billingCycle.toLowerCase()}, renews in ${s.periodEndsInDays} days${s.doctorLimit ? `; custom limit of ${s.doctorLimit} doctors` : ""}`;
      return rows([c.name, plan, state]);
    }),
    "",
    "## Clinic admins (each sees only their own clinic)",
    "",
    rows(["Clinic", "Admin", "Email", "Password"]),
    rows(["---", "---", "---", "---"]),
    ...DEMO_CLINICS.map((c) => rows([c.name, `${c.admin.firstName} ${c.admin.lastName}`, adminEmail(c), DEMO_PASSWORDS.admin])),
    "",
    "## Doctors",
    "",
    rows(["Clinic", "Doctor", "Specialisation", "Email", "Password"]),
    rows(["---", "---", "---", "---", "---"]),
    ...DEMO_CLINICS.flatMap((c) => c.doctors.map((d) => rows([c.name, `Dr. ${d.firstName} ${d.lastName}`, d.specialisation, doctorEmail(c, d), DEMO_PASSWORDS.doctor]))),
    "",
    "## Patients (global accounts; their visits span clinics)",
    "",
    rows(["Patient", "Email", "Password", "Has visits at"]),
    rows(["---", "---", "---", "---"]),
    ...DEMO_PATIENTS.map((p) => {
      const clinics = [...new Set(DEMO_APPOINTMENTS.filter((a) => a.patient === p.key)
        .map((a) => DEMO_CLINICS.find((c) => c.doctors.some((d) => d.key === a.doctor)).name))];
      return rows([`${p.firstName} ${p.lastName}`, patientEmail(p), DEMO_PASSWORDS.patient, clinics.join(", ")]);
    }),
    "",
    "## Platform super-admin",
    "",
    "Not part of the demo set. It comes from `prisma/seed.js` (`ADMIN_EMAIL` / `ADMIN_PASSWORD`, with defaults in that file)",
    "and can see every clinic.",
    "",
  ];
  writeFileSync(DOCS_PATH, lines.join("\n"));
}

seed()
  .then((counts) => {
    writeAccountsDoc();
    console.log("✅ Demo data seeded:", counts);
    console.log("   Logins for every demo account: backend/prisma/DEMO_ACCOUNTS.md");
  })
  .catch((err) => {
    console.error("❌ Demo seed failed:", err.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
