// Verifies the demo data through the real API (the backend must be running):
//   - every demo admin, doctor and patient can log in;
//   - clinic admins and doctors only ever see their own clinic's data;
//   - a clinic admin cannot act on another clinic's doctor;
//   - patients see their own visits across clinics, and public ratings match the reviews;
//   - the public clinic pages list each demo clinic with exactly its own doctors;
//   - each demo clinic has its plan, trial or paid period, seat count and request.
//
//   npm run demo:verify          (API_URL defaults to http://localhost:5000)
import "dotenv/config";
import prisma from "../src/lib/prisma.js";
import {
  DEMO_APPOINTMENTS, DEMO_CLINICS, DEMO_PASSWORDS, DEMO_PATIENTS, DEMO_REVIEWS,
  adminEmail, doctorEmail, patientEmail,
} from "../prisma/demo/demoData.js";

const API = process.env.API_URL || "http://localhost:5000";
let failures = 0;
const check = (ok, label, detail = "") => {
  if (!ok) failures++;
  console.log(`${ok ? "  ✓" : "  ✗"} ${label}${!ok && detail ? `  (${detail})` : ""}`);
};

const call = async (method, path, { token, body } = {}) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json().catch(() => ({})) };
};

async function main() {
  // Resolve ids for the expected results.
  const clinicId = new Map((await prisma.clinic.findMany({ where: { slug: { in: DEMO_CLINICS.map((c) => c.slug) } } })).map((c) => [c.slug, c.id]));
  const doctors = DEMO_CLINICS.flatMap((c) => c.doctors.map((d) => ({ ...d, clinic: c, email: doctorEmail(c, d) })));
  const doctorRows = await prisma.doctor.findMany({ where: { email: { in: doctors.map((d) => d.email) } }, select: { id: true, email: true } });
  const doctorId = new Map(doctors.map((d) => [d.key, doctorRows.find((r) => r.email === d.email)?.id]));
  const patients = DEMO_PATIENTS.map((p) => ({ ...p, email: patientEmail(p) }));
  const patientRows = await prisma.patient.findMany({ where: { email: { in: patients.map((p) => p.email) } }, select: { id: true, email: true } });
  const patientId = new Map(patients.map((p) => [p.key, patientRows.find((r) => r.email === p.email)?.id]));
  const clinicOfDoctor = (key) => doctors.find((d) => d.key === key).clinic.slug;

  console.log(`Verifying demo data against ${API}\n`);

  // 1. Logins
  console.log("Logins");
  const adminToken = new Map();
  for (const c of DEMO_CLINICS) {
    const r = await call("POST", "/api/admin/login", { body: { email: adminEmail(c), password: DEMO_PASSWORDS.admin } });
    const ok = r.status === 200 && r.body.token && r.body.admin?.clinicId === clinicId.get(c.slug) && r.body.admin?.isSuperAdmin === false;
    check(ok, `admin   ${adminEmail(c)}`, `HTTP ${r.status} ${r.body.message || ""}`);
    if (ok) adminToken.set(c.slug, r.body.token);
  }
  const doctorToken = new Map();
  for (const d of doctors) {
    const r = await call("POST", "/api/auth/doctor/login", { body: { email: d.email, password: DEMO_PASSWORDS.doctor } });
    const ok = r.status === 200 && r.body.token && r.body.doctor?.clinicId === clinicId.get(d.clinic.slug);
    check(ok, `doctor  ${d.email}`, `HTTP ${r.status} ${r.body.message || ""}`);
    if (ok) doctorToken.set(d.key, r.body.token);
  }
  const patientToken = new Map();
  for (const p of patients) {
    const r = await call("POST", "/api/auth/login", { body: { email: p.email, password: DEMO_PASSWORDS.patient } });
    const ok = r.status === 200 && Boolean(r.body.token);
    check(ok, `patient ${p.email}`, `HTTP ${r.status} ${r.body.message || ""}`);
    if (ok) patientToken.set(p.key, r.body.token);
  }

  // 2. Clinic admins see only their clinic
  console.log("\nClinic isolation (admins)");
  for (const c of DEMO_CLINICS) {
    const token = adminToken.get(c.slug);
    if (!token) continue;
    const own = clinicId.get(c.slug);

    const docs = (await call("GET", "/api/admin/doctors?status=APPROVED", { token })).body.doctors || [];
    const ownDemo = c.doctors.map((d) => doctorId.get(d.key));
    check(docs.length > 0 && docs.every((d) => d.clinicId === own) && ownDemo.every((id) => docs.some((d) => d.id === id)),
      `${c.name}: doctor list holds only its own ${c.doctors.length} doctors`, `got clinics ${[...new Set(docs.map((d) => d.clinicId))]}`);

    const listed = ((await call("GET", "/api/admin/patients", { token })).body.patients || []).map((p) => p.id);
    const withVisits = new Set((await prisma.appointment.findMany({ where: { clinicId: own }, select: { patientId: true } })).map((a) => a.patientId));
    const expectedDemo = [...new Set(DEMO_APPOINTMENTS.filter((a) => clinicOfDoctor(a.doctor) === c.slug).map((a) => patientId.get(a.patient)))];
    check(listed.every((id) => withVisits.has(id)) && expectedDemo.every((id) => listed.includes(id)),
      `${c.name}: patient list holds only its ${expectedDemo.length} patients with visits there`, `listed ${listed.length}`);

    const noShows = (await call("GET", "/api/admin/no-shows", { token })).body.records || [];
    check(noShows.every((r) => r.clinicId === undefined || r.clinicId === own), `${c.name}: no-show report holds only its own records`);

    const other = DEMO_CLINICS.find((x) => x.slug !== c.slug);
    const foreign = doctorId.get(other.doctors[0].key);
    const write = await call("PATCH", `/api/admin/doctors/${foreign}/status`, { token, body: { status: "APPROVED" } });
    check(write.status === 404 || write.status === 403, `${c.name}: cannot change a doctor at ${other.name}`, `HTTP ${write.status}`);
  }

  // 3. Doctors see only their own appointments
  console.log("\nClinic isolation (doctors)");
  for (const d of doctors) {
    const token = doctorToken.get(d.key);
    if (!token) continue;
    const appts = (await call("GET", "/api/doctor/appointments", { token })).body.appointments || [];
    const expected = DEMO_APPOINTMENTS.filter((a) => a.doctor === d.key);
    const allowed = new Set(expected.map((a) => patientId.get(a.patient)));
    check(appts.length === expected.length && appts.every((a) => allowed.has(a.patientId)),
      `Dr. ${d.firstName} ${d.lastName}: sees exactly their ${expected.length} appointments`, `got ${appts.length}`);
  }

  // 4. Patients see their own visits, across clinics
  console.log("\nPatients");
  for (const p of patients) {
    const token = patientToken.get(p.key);
    if (!token) continue;
    const appts = (await call("GET", "/api/appointments/my", { token })).body.appointments || [];
    const expected = DEMO_APPOINTMENTS.filter((a) => a.patient === p.key);
    const clinicsVisited = new Set(expected.map((a) => clinicOfDoctor(a.doctor))).size;
    const expectedDoctors = new Set(expected.map((a) => doctorId.get(a.doctor)));
    check(appts.length === expected.length && appts.every((a) => expectedDoctors.has(a.doctorId)),
      `${p.firstName} ${p.lastName}: sees their ${expected.length} visits across ${clinicsVisited} clinics`, `got ${appts.length}`);
  }

  // 5. Public doctor list and ratings
  console.log("\nPublic ratings");
  const publicDocs = (await call("GET", "/api/doctors")).body.doctors || [];
  for (const d of doctors) {
    const reviews = DEMO_REVIEWS.filter((r) => r.doctor === d.key);
    const avg = reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 100) / 100 : 0;
    const shown = publicDocs.find((x) => x.id === doctorId.get(d.key));
    check(shown && shown.reviewCount === reviews.length && shown.averageRating === avg,
      `Dr. ${d.firstName} ${d.lastName}: ${reviews.length ? `${avg}★ from ${reviews.length} review(s)` : "listed, no reviews yet"}`,
      shown ? `shown ${shown.averageRating}★ / ${shown.reviewCount}` : "not listed");
  }

  // 6. Public clinic directory (/clinics pages)
  console.log("\nPublic clinics");
  const listed = (await call("GET", "/api/clinics")).body.clinics || [];
  for (const c of DEMO_CLINICS) {
    const reviews = DEMO_REVIEWS.filter((r) => c.doctors.some((d) => d.key === r.doctor));
    const avg = reviews.length ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length) * 100) / 100 : 0;
    const shown = listed.find((x) => x.slug === c.slug);
    check(shown && shown.doctorCount === c.doctors.length && shown.reviewCount === reviews.length && shown.averageRating === avg
      && shown.nameAr === c.profile?.nameAr,
      `${c.name}: listed with ${c.doctors.length} doctors, ${avg}★ from ${reviews.length} reviews, Arabic name`,
      shown ? `shown ${shown.doctorCount} doctors, ${shown.averageRating}★ / ${shown.reviewCount}` : "not listed");

    const page = await call("GET", `/api/clinics/${c.slug}`);
    const pageIds = new Set((page.body.doctors || []).map((d) => d.id));
    const ownIds = c.doctors.map((d) => doctorId.get(d.key));
    check(page.status === 200 && pageIds.size === ownIds.length && ownIds.every((id) => pageIds.has(id)),
      `${c.name}: its page lists exactly its own ${ownIds.length} doctors`, `status ${page.status}, ${pageIds.size} doctors`);

    const filtered = (await call("GET", `/api/doctors?clinic=${c.slug}`)).body.doctors || [];
    check(filtered.length === ownIds.length && filtered.every((d) => d.clinic?.slug === c.slug),
      `${c.name}: /api/doctors?clinic= returns only its doctors`, `got ${filtered.length}`);

    // City, clinic and speciality combine on the doctors page.
    const city = c.profile.city;
    check(shown?.city === city, `${c.name}: listed in ${city}`, `listed in ${shown?.city}`);
    const inCity = (await call("GET", `/api/doctors?city=${encodeURIComponent(city)}`)).body.doctors || [];
    check(ownIds.every((id) => inCity.some((d) => d.id === id)) && inCity.every((d) => d.clinic?.city === city),
      `${city}: /api/doctors?city= includes ${c.name}'s doctors and only doctors in ${city}`, `got ${inCity.length}`);
    const spec = c.doctors[0].specialisation;
    const combined = (await call("GET",
      `/api/doctors?city=${encodeURIComponent(city)}&clinic=${c.slug}&specialisation=${encodeURIComponent(spec)}`)).body.doctors || [];
    const expected = c.doctors.filter((d) => d.specialisation === spec).length;
    check(combined.length === expected && combined.every((d) => d.clinic?.slug === c.slug && d.specialisation === spec),
      `${c.name}: city + clinic + ${spec} returns its ${expected} matching doctor(s)`, `got ${combined.length}`);
    const elsewhere = DEMO_CLINICS.find((o) => o.profile.city !== city);
    const mismatch = (await call("GET", `/api/doctors?city=${encodeURIComponent(elsewhere.profile.city)}&clinic=${c.slug}`)).body.doctors;
    check(Array.isArray(mismatch) && mismatch.length === 0,
      `${c.name}: asking for it in ${elsewhere.profile.city} returns no doctors`, `got ${mismatch?.length}`);
  }

  const unknown = await call("GET", "/api/doctors?city=Atlantis");
  check(unknown.status === 400, "An unknown city is rejected (400)", `status ${unknown.status}`);

  // 7. Subscriptions
  console.log("\nSubscriptions");
  for (const c of DEMO_CLINICS) {
    const token = adminToken.get(c.slug);
    if (!token) continue;
    const want = c.subscription;
    const r = await call("GET", "/api/admin/subscription", { token });
    const sub = r.body.subscription;
    const stage = want.status === "TRIALING" ? "TRIAL" : "ACTIVE";
    check(r.status === 200 && sub?.plan?.code === want.plan && sub?.billingCycle === want.billingCycle
      && r.body.access?.stage === stage && r.body.access?.access === "FULL",
      `${c.name}: ${want.plan} plan, ${stage.toLowerCase()}, full access`,
      `HTTP ${r.status} plan ${sub?.plan?.code} stage ${r.body.access?.stage}`);
    const limit = want.doctorLimit ?? sub?.plan?.maxDoctors ?? null;
    check(r.body.seats?.used === c.doctors.length && r.body.seats?.limit === limit,
      `${c.name}: ${c.doctors.length} of ${limit ?? "unlimited"} doctor seats used`,
      `got ${r.body.seats?.used} of ${r.body.seats?.limit}`);
    check(Boolean(sub?.request) === Boolean(want.request),
      `${c.name}: ${want.request ? "has" : "has no"} pending plan request`);
    const platform = await call("GET", "/api/admin/clinics", { token });
    check(platform.status === 403, `${c.name}: its admin cannot open the platform clinic list`, `HTTP ${platform.status}`);
    const doctorKey = c.doctors[0].key;
    const access = await call("GET", "/api/clinic-access", { token: doctorToken.get(doctorKey) });
    check(access.status === 200 && access.body.access?.access === "FULL" && access.body.plan?.code === want.plan,
      `${c.name}: its doctors see full access on the ${want.plan} plan`, `HTTP ${access.status}`);
  }

  console.log(failures ? `\n❌ ${failures} check(s) failed` : "\n✅ All demo checks passed");
  process.exitCode = failures ? 1 : 0;
}

main()
  .catch((err) => { console.error("❌ Verification could not run:", err.message); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
