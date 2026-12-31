import prisma from "../src/lib/prisma.js";
import bcryptjs from "bcryptjs";
import { ensureSpecialties, seedSpecialtiesIfEmpty } from "../src/lib/specialties.js";
import { ensureClinicSubscription } from "../src/lib/subscription.js";

async function main() {
  console.log("🌱 Seeding database with demo data...");
  await seedSpecialtiesIfEmpty(prisma);
  await ensureSpecialties(["Cardiology", "Dermatology", "General Practice"], prisma);

  // 1. Create/ensure clinic
  const clinic = await prisma.clinic.upsert({
    where: { slug: "default" },
    update: {},
    create: { name: "Healthcare Plus Clinic", slug: "default", status: "ACTIVE", city: "Amman" },
  });
  await ensureClinicSubscription(prisma, clinic.id);
  console.log(`✅ Clinic: ${clinic.name}`);

  // 2. Create super-admin
  const adminHash = await bcryptjs.hash("Admin@1234", 10);
  const admin = await prisma.admin.upsert({
    where: { email: "admin@dams.com" },
    update: { isSuperAdmin: true },
    create: {
      email: "admin@dams.com",
      password: adminHash,
      firstName: "Super",
      lastName: "Admin",
      isSuperAdmin: true,
    },
  });
  console.log(`✅ Admin: ${admin.email}`);

  // 3. Create tenant admin for the clinic
  const tenantAdminHash = await bcryptjs.hash("TenantAdmin@123", 10);
  const tenantAdmin = await prisma.admin.upsert({
    where: { email: "clinic.admin@dams.com" },
    update: {},
    create: {
      email: "clinic.admin@dams.com",
      password: tenantAdminHash,
      firstName: "Clinic",
      lastName: "Admin",
      clinicId: clinic.id,
      isSuperAdmin: false,
    },
  });
  console.log(`✅ Tenant Admin: ${tenantAdmin.email}`);

  // 4. Create doctors
  const doctorPassword = await bcryptjs.hash("Doctor@1234", 10);
  const doctors = await Promise.all([
    prisma.doctor.upsert({
      where: { email: "dr.smith@clinic.com" },
      update: {},
      create: {
        clinicId: clinic.id,
        firstName: "John",
        lastName: "Smith",
        email: "dr.smith@clinic.com",
        password: doctorPassword,
        phone: "+1-555-0101",
        specialisation: "Cardiology",
        status: "APPROVED",
        profileStatus: "APPROVED",
        profilePhoto: "https://via.placeholder.com/150?text=Dr.+Smith",
        bio: "Experienced cardiologist with 15 years of practice",
        experience: "15 years",
        qualifications: "MD, Board Certified in Cardiology",
        consultationFee: 150,
        appointmentDuration: 30,
      },
    }),
    prisma.doctor.upsert({
      where: { email: "dr.patel@clinic.com" },
      update: {},
      create: {
        clinicId: clinic.id,
        firstName: "Priya",
        lastName: "Patel",
        email: "dr.patel@clinic.com",
        password: doctorPassword,
        phone: "+1-555-0102",
        specialisation: "Dermatology",
        status: "APPROVED",
        profileStatus: "APPROVED",
        profilePhoto: "https://via.placeholder.com/150?text=Dr.+Patel",
        bio: "Specialist in skin conditions and cosmetic treatments",
        experience: "12 years",
        qualifications: "MD, Dermatology Specialist",
        consultationFee: 120,
        appointmentDuration: 30,
      },
    }),
    prisma.doctor.upsert({
      where: { email: "dr.johnson@clinic.com" },
      update: {},
      create: {
        clinicId: clinic.id,
        firstName: "Michael",
        lastName: "Johnson",
        email: "dr.johnson@clinic.com",
        password: doctorPassword,
        phone: "+1-555-0103",
        specialisation: "General Practice",
        status: "APPROVED",
        profileStatus: "APPROVED",
        profilePhoto: "https://via.placeholder.com/150?text=Dr.+Johnson",
        bio: "General practitioner focused on preventive care",
        experience: "8 years",
        qualifications: "MD, Family Medicine",
        consultationFee: 100,
        appointmentDuration: 30,
      },
    }),
  ]);
  console.log(`✅ Created ${doctors.length} doctors`);

  // 5. Create patients
  const patientPassword = await bcryptjs.hash("Patient@123", 10);
  const patients = await Promise.all([
    prisma.patient.upsert({
      where: { email: "john.doe@email.com" },
      update: {},
      create: {
        firstName: "John",
        lastName: "Doe",
        email: "john.doe@email.com",
        password: patientPassword,
        phone: "+1-555-1001",
        address: "123 Main St, New York, NY 10001",
        dateOfBirth: new Date("1990-05-15"),
        status: "ACTIVE",
      },
    }),
    prisma.patient.upsert({
      where: { email: "sarah.williams@email.com" },
      update: {},
      create: {
        firstName: "Sarah",
        lastName: "Williams",
        email: "sarah.williams@email.com",
        password: patientPassword,
        phone: "+1-555-1002",
        address: "456 Oak Ave, Boston, MA 02101",
        dateOfBirth: new Date("1985-08-22"),
        status: "ACTIVE",
      },
    }),
    prisma.patient.upsert({
      where: { email: "robert.brown@email.com" },
      update: {},
      create: {
        firstName: "Robert",
        lastName: "Brown",
        email: "robert.brown@email.com",
        password: patientPassword,
        phone: "+1-555-1003",
        address: "789 Pine Rd, Chicago, IL 60601",
        dateOfBirth: new Date("1992-03-10"),
        status: "ACTIVE",
      },
    }),
  ]);
  console.log(`✅ Created ${patients.length} patients`);

  // 6. Create appointments
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);

  const appointments = await Promise.all([
    prisma.appointment.create({
      data: {
        clinicId: clinic.id,
        patientId: patients[0].id,
        doctorId: doctors[0].id,
        date: tomorrow,
        time: "09:00",
        reason: "Heart checkup",
        status: "CONFIRMED",
      },
    }).catch(() => null),
    prisma.appointment.create({
      data: {
        clinicId: clinic.id,
        patientId: patients[1].id,
        doctorId: doctors[1].id,
        date: nextWeek,
        time: "14:00",
        reason: "Skin consultation",
        status: "PENDING",
      },
    }).catch(() => null),
    prisma.appointment.create({
      data: {
        clinicId: clinic.id,
        patientId: patients[0].id,
        doctorId: doctors[2].id,
        date: new Date(tomorrow.getTime() + 2 * 24 * 60 * 60 * 1000),
        time: "10:30",
        reason: "General checkup",
        status: "COMPLETED",
      },
    }).catch(() => null),
  ]);
  console.log(`✅ Created ${appointments.filter(Boolean).length} appointments`);

  // 7. Create reviews for completed appointments
  const completedAppts = appointments.filter(Boolean);
  if (completedAppts[2]) {
    await prisma.review.create({
      data: {
        clinicId: clinic.id,
        doctorId: doctors[2].id,
        patientId: patients[0].id,
        rating: 5,
        comment: "Excellent doctor, very professional and caring. Highly recommended!",
      },
    }).catch(() => null);
  }

  const reviews = await prisma.review.findMany({ where: { clinicId: clinic.id } });
  console.log(`✅ Created ${reviews.length} reviews`);

  // 8. Create doctor availability
  const days = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"];
  for (const doctor of doctors) {
    for (const day of days) {
      await prisma.availability.create({
        data: {
          doctorId: doctor.id,
          day,
          startTime: "09:00",
          endTime: "17:00",
          isActive: true,
        },
      }).catch(() => null);
    }
  }
  console.log(`✅ Set availability for ${doctors.length} doctors`);

  console.log("\n✨ Database seeding complete!");
  console.log("\n📋 TEST CREDENTIALS:\n");
  console.log("👨‍💼 SUPER ADMIN (Platform):");
  console.log("   Email: admin@dams.com");
  console.log("   Password: Admin@1234\n");
  console.log("👩‍💼 CLINIC ADMIN (Clinic Management):");
  console.log("   Email: clinic.admin@dams.com");
  console.log("   Password: TenantAdmin@123\n");
  console.log("👨‍⚕️ DOCTOR (Cardiology):");
  console.log("   Email: dr.smith@clinic.com");
  console.log("   Password: Doctor@1234\n");
  console.log("👨‍⚕️ DOCTOR (Dermatology):");
  console.log("   Email: dr.patel@clinic.com");
  console.log("   Password: Doctor@1234\n");
  console.log("👨‍⚕️ DOCTOR (General Practice):");
  console.log("   Email: dr.johnson@clinic.com");
  console.log("   Password: Doctor@1234\n");
  console.log("👤 PATIENT:");
  console.log("   Email: john.doe@email.com");
  console.log("   Password: Patient@123\n");
  console.log("👤 PATIENT:");
  console.log("   Email: sarah.williams@email.com");
  console.log("   Password: Patient@123\n");
  console.log("👤 PATIENT:");
  console.log("   Email: robert.brown@email.com");
  console.log("   Password: Patient@123\n");
}

main()
  .catch((e) => {
    console.error("❌ Seeding failed:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
