// Public clinic directory: GET /api/clinics, GET /api/clinics/:slug and the
// ?clinic= filter on GET /api/doctors. Only active clinics and approved
// doctors may appear, and nothing private (passwords, admin data) may leak.
import request from "supertest";
import bcrypt  from "bcryptjs";
import app     from "../app.js";
import prisma  from "../lib/prisma.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";

const SUFFIX = `${Date.now()}`;
const slugOf = (tag) => `pubclinic-${tag}-${SUFFIX}`;
const ids = { clinics: [], doctors: [], patients: [] };
const doctors = {};

const makeDoctor = async (clinicId, tag, specialisation, overrides = {}) => {
  const doctor = await prisma.doctor.create({
    data: {
      clinicId,
      firstName: "Pub",
      lastName: tag,
      email: `pubclinic_${tag}_${SUFFIX}@gmail.com`,
      password: "not-a-real-hash",
      phone: "0770000000",
      specialisation,
      status: "APPROVED",
      profileStatus: "APPROVED",
      consultationFee: 25,
      ...overrides,
    },
  });
  ids.doctors.push(doctor.id);
  return doctor;
};

beforeAll(async () => {
  const active = await prisma.clinic.create({
    data: {
      name: "Pub Active Clinic",
      nameAr: "عيادة تجريبية",
      slug: slugOf("active"),
      city: "Amman",
      cityAr: "عمّان",
      description: "A test clinic.",
      phone: "+962 6 000 0000",
    },
  });
  const suspended = await prisma.clinic.create({ data: { name: "Pub Suspended Clinic", slug: slugOf("suspended"), status: "SUSPENDED" } });
  const empty = await prisma.clinic.create({ data: { name: "Pub Empty Clinic", slug: slugOf("empty") } });
  ids.clinics.push(active.id, suspended.id, empty.id);

  doctors.cardio = await makeDoctor(active.id, "Cardio", "Cardiology");
  doctors.derm = await makeDoctor(active.id, "Derm", "Dermatology");
  doctors.pending = await makeDoctor(active.id, "Pending", "Neurology", { status: "PENDING" });
  doctors.draft = await makeDoctor(active.id, "Draft", "ENT", { profileStatus: "PENDING_REVIEW" });
  doctors.suspendedClinic = await makeDoctor(suspended.id, "Hidden", "Cardiology");
  // The empty clinic only has an unapproved doctor, so it must not be listed.
  await makeDoctor(empty.id, "Unapproved", "Cardiology", { status: "PENDING" });

  // Reviews: 5 and 4 for listed doctors, 1 for the unapproved doctor (must not count).
  const hashed = await bcrypt.hash("Test@1234", 4);
  const ratings = [[doctors.cardio, 5], [doctors.derm, 4], [doctors.pending, 1]];
  for (const [i, [doctor, rating]] of ratings.entries()) {
    const patient = await prisma.patient.create({
      data: { firstName: "Pub", lastName: `Reviewer${i}`, email: `pubclinic_pat${i}_${SUFFIX}@gmail.com`, password: hashed, phone: "0770000001" },
    });
    ids.patients.push(patient.id);
    await prisma.review.create({ data: { clinicId: active.id, doctorId: doctor.id, patientId: patient.id, rating } });
  }
});

afterAll(async () => {
  await prisma.review.deleteMany({ where: { doctorId: { in: ids.doctors } } });
  await prisma.doctor.deleteMany({ where: { id: { in: ids.doctors } } });
  await prisma.patient.deleteMany({ where: { id: { in: ids.patients } } });
  await prisma.clinic.deleteMany({ where: { id: { in: ids.clinics } } });
  await prisma.$disconnect();
});

describe("GET /api/clinics", () => {
  it("lists active clinics that have listed doctors, with a summary", async () => {
    const res = await request(app).get("/api/clinics");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    const slugs = res.body.clinics.map((c) => c.slug);
    expect(slugs).toContain(slugOf("active"));
    expect(slugs).not.toContain(slugOf("suspended"));
    expect(slugs).not.toContain(slugOf("empty"));

    const clinic = res.body.clinics.find((c) => c.slug === slugOf("active"));
    expect(clinic).toMatchObject({
      name: "Pub Active Clinic",
      nameAr: "عيادة تجريبية",
      city: "Amman",
      cityAr: "عمّان",
      doctorCount: 2,
      specialisations: ["Cardiology", "Dermatology"],
      averageRating: 4.5,
      reviewCount: 2,
    });
    expect(clinic).not.toHaveProperty("status");
    expect(clinic).not.toHaveProperty("doctors");
  });
});

describe("GET /api/clinics/:slug", () => {
  it("returns the clinic and only its listed doctors", async () => {
    const res = await request(app).get(`/api/clinics/${slugOf("active")}`);
    expect(res.status).toBe(200);
    expect(res.body.clinic).toMatchObject({ slug: slugOf("active"), doctorCount: 2, averageRating: 4.5, reviewCount: 2 });

    const listed = res.body.doctors.map((d) => d.id).sort();
    expect(listed).toEqual([doctors.cardio.id, doctors.derm.id].sort());

    const cardio = res.body.doctors.find((d) => d.id === doctors.cardio.id);
    expect(cardio).toMatchObject({ averageRating: 5, reviewCount: 1, clinic: { slug: slugOf("active"), name: "Pub Active Clinic" } });
    expect(cardio).not.toHaveProperty("password");
    expect(cardio).not.toHaveProperty("email");
  });

  it("accepts the slug in any letter case", async () => {
    const res = await request(app).get(`/api/clinics/${slugOf("active").toUpperCase()}`);
    expect(res.status).toBe(200);
  });

  it("returns 404 for a suspended, unknown or malformed slug", async () => {
    for (const slug of [slugOf("suspended"), `missing-${SUFFIX}`, "bad_slug!", "-"]) {
      const res = await request(app).get(`/api/clinics/${encodeURIComponent(slug)}`);
      expect(res.status).toBe(404);
    }
  });
});

describe("GET /api/doctors?clinic=", () => {
  it("narrows the doctor list to one clinic and labels each doctor with it", async () => {
    const res = await request(app).get(`/api/doctors?clinic=${slugOf("active")}`);
    expect(res.status).toBe(200);
    expect(res.body.doctors.map((d) => d.id).sort()).toEqual([doctors.cardio.id, doctors.derm.id].sort());
    res.body.doctors.forEach((d) => expect(d.clinic.slug).toBe(slugOf("active")));
  });

  it("returns no doctors for a suspended clinic", async () => {
    const res = await request(app).get(`/api/doctors?clinic=${slugOf("suspended")}`);
    expect(res.status).toBe(200);
    expect(res.body.doctors).toEqual([]);
  });

  it("still lists doctors from every clinic without the filter", async () => {
    const res = await request(app).get("/api/doctors");
    const listed = res.body.doctors.map((d) => d.id);
    expect(listed).toEqual(expect.arrayContaining([doctors.cardio.id, doctors.derm.id]));
    expect(listed).not.toContain(doctors.pending.id);
  });

  it("includes the clinic on the public doctor profile", async () => {
    const res = await request(app).get(`/api/doctors/${doctors.derm.id}`);
    expect(res.status).toBe(200);
    expect(res.body.doctor.clinic).toEqual({
      id: ids.clinics[0], slug: slugOf("active"), name: "Pub Active Clinic", nameAr: "عيادة تجريبية", city: "Amman", cityAr: "عمّان",
    });
  });
});
