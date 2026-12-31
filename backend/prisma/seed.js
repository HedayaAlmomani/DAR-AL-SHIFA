import prisma from "../src/lib/prisma.js";
import bcryptjs from "bcryptjs";

async function main() {
  const email    = process.env.ADMIN_EMAIL    || "admin@dams.com";
  const password = process.env.ADMIN_PASSWORD || "Admin@1234";

  const hashed = await bcryptjs.hash(password, 10);

  // Ensure a default clinic exists (also created by the multi-tenancy migration).
  await prisma.clinic.upsert({
    where:  { slug: "default" },
    update: {},
    create: { name: "Default Clinic", slug: "default", status: "ACTIVE" },
  });

  // The bootstrap admin is a platform super-admin (no clinic, manages all).
  await prisma.admin.upsert({
    where:  { email },
    update: { isSuperAdmin: true },
    create: {
      email,
      password:  hashed,
      firstName: "Admin",
      lastName:  "User",
      isSuperAdmin: true,
    },
  });

  console.log(`✅ Super-admin seeded → ${email}`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
