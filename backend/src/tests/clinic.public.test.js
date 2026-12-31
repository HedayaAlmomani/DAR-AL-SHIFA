// Public clinic directory: GET /api/clinics, GET /api/clinics/:slug and the
// ?city= / ?clinic= / ?specialisation= filters on GET /api/doctors. Only
// active clinics and approved doctors may appear, and nothing private
// (passwords, admin data) may leak.
import request from "supertest";
import bcrypt  from "bcryptjs";
import app     from "../app.js";
import prisma  from "../lib/prisma.js";
import { describe, it, expect, beforeAll, afterAll } from "@jest/globals";
import { subscribeClinics } from "./test-setup.js";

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
      description: "A test clinic.",
      phone: "+962 6 000 0000",
    },
  });
  const suspended = await prisma.clinic.create({ data: { name: "Pub Suspended Clinic", slug: slugOf("suspended"), status: "SUSPENDED", city: "Amman" } });
  const empty = await prisma.clinic.create({ data: { name: "Pub Empty Clinic", slug: slugOf("empty"), city: "Amman" } });
  // A second active clinic in another city, for the combined filters.
  const aqaba = await prisma.clinic.create({ data: { name: "Pub Aqaba Clinic", slug: slugOf("aqaba"), city: "Aqaba" } });
  ids.clinics.push(active.id, suspended.id, empty.id, aqaba.id);
  await subscribeClinics(...ids.clinics);

  doctors.cardio = await makeDoctor(active.id, "Cardio", "Cardiology");
  doctors.derm = await makeDoctor(active.id, "Derm", "Dermatology");
  doctors.pending = await makeDoctor(active.id, "Pending", "Neurology", { status: "PENDING" });
  doctors.draft = await makeDoctor(active.id, "Draft", "ENT", { profileStatus: "PENDING_REVIEW" });
  doctors.suspendedClinic = await makeDoctor(suspended.id, "Hidden", "Cardiology");
  // The empty clinic only has an unapproved doctor, so it must not be listed.
  await makeDoctor(empty.id, "Unapproved", "Cardiology", { status: "PENDING" });
  doctors.aqabaCardio = await makeDoctor(aqaba.id, "AqabaCardio", "Cardiology");
  doctors.aqabaEnt = await makeDoctor(aqaba.id, "AqabaEnt", "ENT");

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
      doctorCount: 2,
      specialisations: ["Cardiology", "Dermatology"],
      averageRating: 4.5,
      reviewCount: 2,
    });
    expect(clinic).not.toHaveProperty("status");
    expect(clinic).not.toHaveProperty("cityAr");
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
      id: ids.clinics[0], slug: slugOf("active"), name: "Pub Active Clinic", nameAr: "عيادة تجريبية", city: "Amman",
    });
  });
});

describe("GET /api/doctors?city= (combined filters)", () => {
  const ids_ = (res) => res.body.doctors.map((d) => d.id);
  const mine = () => new Set(Object.values(doctors).map((d) => d.id));
  const onlyMine = (res) => ids_(res).filter((id) => mine().has(id)).sort();

  it("lists only doctors whose clinic is in that city", async () => {
    const res = await request(app).get("/api/doctors?city=Aqaba");
    expect(res.status).toBe(200);
    expect(onlyMine(res)).toEqual([doctors.aqabaCardio.id, doctors.aqabaEnt.id].sort());
    res.body.doctors.forEach((d) => expect(d.clinic.city).toBe("Aqaba"));
  });

  it("matches the city in any letter case and ignores spaces around it", async () => {
    const res = await request(app).get(`/api/doctors?city=${encodeURIComponent("  aQaBa ")}`);
    expect(res.status).toBe(200);
    expect(onlyMine(res)).toEqual([doctors.aqabaCardio.id, doctors.aqabaEnt.id].sort());
  });

  it("combines city and speciality", async () => {
    const res = await request(app).get("/api/doctors?city=Aqaba&specialisation=Cardiology");
    expect(onlyMine(res)).toEqual([doctors.aqabaCardio.id]);
    const amman = await request(app).get("/api/doctors?city=Amman&specialisation=Cardiology");
    expect(onlyMine(amman)).toEqual([doctors.cardio.id]);
  });

  it("combines city, clinic and speciality", async () => {
    const res = await request(app).get(`/api/doctors?city=Amman&clinic=${slugOf("active")}&specialisation=Dermatology`);
    expect(onlyMine(res)).toEqual([doctors.derm.id]);
  });

  it("returns nothing when the clinic is not in the chosen city", async () => {
    const res = await request(app).get(`/api/doctors?city=Aqaba&clinic=${slugOf("active")}`);
    expect(res.status).toBe(200);
    expect(res.body.doctors).toEqual([]);
  });

  it("never lists doctors of a suspended clinic when filtering by city", async () => {
    const res = await request(app).get("/api/doctors?city=Amman");
    expect(ids_(res)).not.toContain(doctors.suspendedClinic.id);
  });

  it("rejects a city that is not in the list", async () => {
    const res = await request(app).get("/api/doctors?city=Atlantis");
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Unknown city");
  });

  it("ignores an empty city", async () => {
    const res = await request(app).get("/api/doctors?city=");
    expect(res.status).toBe(200);
    expect(ids_(res)).toEqual(expect.arrayContaining([doctors.cardio.id, doctors.aqabaEnt.id]));
  });
});

describe("Clinic.city", () => {
  it("is required for every clinic", async () => {
    await expect(prisma.clinic.create({ data: { name: "No City", slug: slugOf("nocity") } })).rejects.toThrow();
  });
});
