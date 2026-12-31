// Specialities are stored in the database: anyone can list them, platform
// super-admins add, rename and delete them, and doctors must pick one of them.
import request from "supertest";
import bcrypt  from "bcryptjs";
import jwt     from "jsonwebtoken";
import app     from "../app.js";
import prisma  from "../lib/prisma.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import { subscribeClinics } from "./test-setup.js";

const SUFFIX = `${Date.now()}`;
const tagged = (name) => `${name} ${SUFFIX}`;
const sign = (id, email, role) => jwt.sign({ id, email, role }, process.env.JWT_SECRET, { expiresIn: "1h" });

const ids = { clinics: [], doctors: [], admins: [], specialties: [] };
const emails = [];
let superToken;
let clinicAdminToken;
let doctorToken;
let doctorA;
let shared;   // a speciality two doctors in two clinics have

const auth = (token) => ({ Authorization: `Bearer ${token}` });
const createAs = (token, body) => request(app).post("/api/admin/specialties").set(auth(token)).send(body);
const keep = (res) => { if (res.body?.specialty?.id) ids.specialties.push(res.body.specialty.id); return res; };

beforeAll(async () => {
  const hashed = await bcrypt.hash("Test@1234", 10);
  const [clinicA, clinicB] = await Promise.all(["a", "b"].map((t) =>
    prisma.clinic.create({ data: { name: `Spec Clinic ${t}`, slug: `spec-${t}-${SUFFIX}`, city: "Amman" } })));
  ids.clinics.push(clinicA.id, clinicB.id);
  await subscribeClinics(clinicA.id, clinicB.id);

  shared = await prisma.specialty.create({ data: { name: tagged("Spec Shared"), nameAr: "تخصص مشترك" } });
  ids.specialties.push(shared.id);

  const makeDoctor = (clinicId, tag) => prisma.doctor.create({
    data: {
      clinicId, firstName: "Spec", lastName: tag, email: `spec_doc_${tag}_${SUFFIX}@gmail.com`, password: hashed,
      phone: "0770000000", specialisation: shared.name, status: "APPROVED", profileStatus: "APPROVED",
      bio: "Bio", qualifications: "MBBS", experience: "5 years", consultationFee: 20,
    },
  });
  doctorA = await makeDoctor(clinicA.id, "a");
  const doctorB = await makeDoctor(clinicB.id, "b");
  ids.doctors.push(doctorA.id, doctorB.id);
  doctorToken = sign(doctorA.id, doctorA.email, "doctor");

  const superAdmin = await prisma.admin.create({
    data: { isSuperAdmin: true, email: `spec_super_${SUFFIX}@gmail.com`, password: hashed, firstName: "Spec", lastName: "Super" },
  });
  const clinicAdmin = await prisma.admin.create({
    data: { clinicId: clinicA.id, email: `spec_admin_${SUFFIX}@gmail.com`, password: hashed, firstName: "Spec", lastName: "Admin" },
  });
  ids.admins.push(superAdmin.id, clinicAdmin.id);
  superToken = sign(superAdmin.id, superAdmin.email, "admin");
  clinicAdminToken = sign(clinicAdmin.id, clinicAdmin.email, "admin");
});

afterAll(async () => {
  const registered = await prisma.doctor.findMany({ where: { email: { in: emails } }, select: { id: true } });
  await prisma.doctor.deleteMany({ where: { id: { in: [...ids.doctors, ...registered.map((d) => d.id)] } } });
  await prisma.auditLog.deleteMany({ where: { targetType: "Specialty", targetId: { in: ids.specialties } } });
  await prisma.specialty.deleteMany({ where: { id: { in: ids.specialties } } });
  await prisma.admin.deleteMany({ where: { id: { in: ids.admins } } });
  await prisma.clinic.deleteMany({ where: { id: { in: ids.clinics } } });
  await prisma.$disconnect();
});

describe("GET /api/specialties (public)", () => {
  it("lists the specialities from the database without a login, sorted by name", async () => {
    const res = await request(app).get("/api/specialties");
    expect(res.status).toBe(200);
    const names = res.body.specialties.map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(["Cardiology", "General Practice", shared.name]));
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const row = res.body.specialties.find((s) => s.name === shared.name);
    expect(row).toEqual({ id: shared.id, name: shared.name, nameAr: "تخصص مشترك", doctorCount: 2 });
  });

  it("includes the Arabic names of the default specialities", async () => {
    const res = await request(app).get("/api/specialties");
    expect(res.body.specialties.find((s) => s.name === "Cardiology").nameAr).toBe("أمراض القلب");
  });
});

describe("GET /api/admin/specialties", () => {
  it("needs an admin", async () => {
    expect((await request(app).get("/api/admin/specialties")).status).toBe(401);
    expect((await request(app).get("/api/admin/specialties").set(auth(doctorToken))).status).toBe(403);
  });

  it("counts every clinic's doctors for a super-admin and only their own for a clinic admin", async () => {
    const all = await request(app).get("/api/admin/specialties").set(auth(superToken));
    expect(all.status).toBe(200);
    expect(all.body.specialties.find((s) => s.id === shared.id).doctorCount).toBe(2);

    const own = await request(app).get("/api/admin/specialties").set(auth(clinicAdminToken));
    expect(own.status).toBe(200);
    expect(own.body.specialties.find((s) => s.id === shared.id).doctorCount).toBe(1);
  });
});

describe("Adding, renaming and deleting (super-admin only)", () => {
  it("lets a super-admin add a speciality and records it in the audit log", async () => {
    const res = keep(await createAs(superToken, { name: `  ${tagged("Spec   Endocrinology")} `, nameAr: " الغدد الصماء " }));
    expect(res.status).toBe(201);
    expect(res.body.specialty).toMatchObject({ name: tagged("Spec Endocrinology"), nameAr: "الغدد الصماء", doctorCount: 0 });

    const listed = await request(app).get("/api/specialties");
    expect(listed.body.specialties.map((s) => s.name)).toContain(tagged("Spec Endocrinology"));
    const audit = await prisma.auditLog.findFirst({ where: { action: "SPECIALTY_CREATED", targetId: res.body.specialty.id } });
    expect(audit).toMatchObject({ actorType: "ADMIN", targetType: "Specialty" });
  });

  it("stores an empty Arabic name as none", async () => {
    const res = keep(await createAs(superToken, { name: tagged("Spec NoArabic"), nameAr: "  " }));
    expect(res.status).toBe(201);
    expect(res.body.specialty.nameAr).toBeNull();
  });

  it("refuses clinic admins and doctors", async () => {
    expect((await createAs(clinicAdminToken, { name: tagged("Spec Nope") })).status).toBe(403);
    expect((await createAs(doctorToken, { name: tagged("Spec Nope") })).status).toBe(403);
    expect((await request(app).patch(`/api/admin/specialties/${shared.id}`).set(auth(clinicAdminToken)).send({ nameAr: "x" })).status).toBe(403);
    expect((await request(app).delete(`/api/admin/specialties/${shared.id}`).set(auth(clinicAdminToken))).status).toBe(403);
    expect(await prisma.specialty.findFirst({ where: { name: tagged("Spec Nope") } })).toBeNull();
  });

  it("rejects a missing, too short, too long or letter-less name with a field error", async () => {
    for (const name of [undefined, "", "   ", "A", "x".repeat(61), "1234"]) {
      const res = await createAs(superToken, { name });
      expect(res.status).toBe(400);
      expect(res.body.errors[0].field).toBe("name");
    }
    const longArabic = await createAs(superToken, { name: tagged("Spec Long Arabic"), nameAr: "ع".repeat(61) });
    expect(longArabic.status).toBe(400);
    expect(longArabic.body.errors[0].field).toBe("nameAr");
  });

  it("rejects a name that already exists, ignoring case and spaces", async () => {
    const res = await createAs(superToken, { name: "  cardiology " });
    expect(res.status).toBe(409);
    expect(res.body.errors[0]).toEqual({ field: "name", message: 'A speciality named "Cardiology" already exists' });
  });

  it("renames a speciality for every doctor who has it", async () => {
    const res = await request(app).patch(`/api/admin/specialties/${shared.id}`).set(auth(superToken))
      .send({ name: tagged("Spec Shared Renamed"), nameAr: "تخصص جديد" });
    expect(res.status).toBe(200);
    expect(res.body.specialty).toMatchObject({ id: shared.id, name: tagged("Spec Shared Renamed"), nameAr: "تخصص جديد" });
    expect(res.body.doctorsUpdated).toBe(2);

    const doctors = await prisma.doctor.findMany({ where: { id: { in: ids.doctors } }, select: { specialisation: true } });
    expect(doctors.map((d) => d.specialisation)).toEqual([tagged("Spec Shared Renamed"), tagged("Spec Shared Renamed")]);
    // The doctors directory filters by the new name.
    const filtered = await request(app).get("/api/doctors").query({ specialisation: tagged("Spec Shared Renamed") });
    expect(filtered.body.doctors.map((d) => d.id).sort()).toEqual([...ids.doctors].sort());
    const audit = await prisma.auditLog.findFirst({ where: { action: "SPECIALTY_UPDATED", targetId: shared.id } });
    expect(audit.details).toContain("renamed");
  });

  it("allows changing only the letter case, but not taking another speciality's name", async () => {
    const created = keep(await createAs(superToken, { name: tagged("spec casing") }));
    const recased = await request(app).patch(`/api/admin/specialties/${created.body.specialty.id}`).set(auth(superToken))
      .send({ name: tagged("Spec Casing") });
    expect(recased.status).toBe(200);
    expect(recased.body.specialty.name).toBe(tagged("Spec Casing"));

    const clash = await request(app).patch(`/api/admin/specialties/${created.body.specialty.id}`).set(auth(superToken))
      .send({ name: "CARDIOLOGY" });
    expect(clash.status).toBe(409);
  });

  it("answers 400 for a bad id or an empty update and 404 for an unknown one", async () => {
    expect((await request(app).patch("/api/admin/specialties/abc").set(auth(superToken)).send({ name: "Xyz" })).status).toBe(400);
    expect((await request(app).patch(`/api/admin/specialties/${shared.id}`).set(auth(superToken)).send({})).status).toBe(400);
    expect((await request(app).patch("/api/admin/specialties/99999999").set(auth(superToken)).send({ name: tagged("Spec Ghost") })).status).toBe(404);
    expect((await request(app).delete("/api/admin/specialties/99999999").set(auth(superToken))).status).toBe(404);
  });

  it("will not delete a speciality doctors still have", async () => {
    const res = await request(app).delete(`/api/admin/specialties/${shared.id}`).set(auth(superToken));
    expect(res.status).toBe(409);
    expect(res.body.doctorCount).toBe(2);
    expect(await prisma.specialty.findUnique({ where: { id: shared.id } })).not.toBeNull();
  });

  it("deletes an unused speciality and records it", async () => {
    const created = keep(await createAs(superToken, { name: tagged("Spec Temporary") }));
    const id = created.body.specialty.id;
    const res = await request(app).delete(`/api/admin/specialties/${id}`).set(auth(superToken));
    expect(res.status).toBe(200);
    expect(await prisma.specialty.findUnique({ where: { id } })).toBeNull();
    expect(await prisma.auditLog.findFirst({ where: { action: "SPECIALTY_DELETED", targetId: id } })).not.toBeNull();
  });

  it("the database itself refuses a doctor whose speciality is not in the list", async () => {
    await expect(prisma.doctor.create({
      data: {
        clinicId: ids.clinics[0], firstName: "No", lastName: "Spec", email: `spec_nolist_${SUFFIX}@gmail.com`,
        password: "x", phone: "0770000000", specialisation: tagged("Spec Not In List"),
      },
    })).rejects.toThrow();
  });
});

describe("Doctors pick a speciality from the list", () => {
  const register = (specialisation, tag) => {
    const email = `spec_reg_${tag}_${SUFFIX}@gmail.com`;
    emails.push(email);
    return request(app).post("/api/auth/doctor/register").send({
      firstName: "Reg", lastName: tag, email, password: "password123", phone: "0501234567", specialisation,
    });
  };

  it("registers a doctor with a listed speciality, stored with its exact name", async () => {
    const res = await register("  general practice ", "ok");
    expect(res.status).toBe(201);
    expect(res.body.doctor.specialisation).toBe("General Practice");
  });

  it("refuses a speciality that is not in the list, with a field error", async () => {
    const res = await register("Astrology", "bad");
    expect(res.status).toBe(400);
    expect(res.body.errors).toEqual([{ field: "specialisation", message: "Please choose a speciality from the list" }]);
    expect(await prisma.doctor.findUnique({ where: { email: `spec_reg_bad_${SUFFIX}@gmail.com` } })).toBeNull();
  });

  it("lets a doctor change their profile to another listed speciality, but not to an unknown one", async () => {
    const profile = { bio: "Bio", qualifications: "MBBS", experience: "5 years", consultationFee: 20 };
    const bad = await request(app).put("/api/doctor/profile").set(auth(doctorToken)).send({ ...profile, specialisation: "Astrology" });
    expect(bad.status).toBe(400);
    expect(bad.body.errors[0].field).toBe("specialisation");

    const ok = await request(app).put("/api/doctor/profile").set(auth(doctorToken)).send({ ...profile, specialisation: "neurology" });
    expect(ok.status).toBe(200);
    expect(ok.body.doctor?.specialisation ?? (await prisma.doctor.findUnique({ where: { id: doctorA.id } })).specialisation).toBe("Neurology");
  });
});
