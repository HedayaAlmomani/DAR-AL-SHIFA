// Test helper: get the default clinic for use in tests
import prisma from "../lib/prisma.js";

export const getDefaultClinicId = async () => {
  const clinic = await prisma.clinic.findUnique({
    where: { slug: "default" },
  });
  if (!clinic) {
    throw new Error("Default clinic not found. Run migrations and seeding.");
  }
  return clinic.id;
};
