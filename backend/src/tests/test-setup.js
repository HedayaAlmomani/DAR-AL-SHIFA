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

// Every clinic has a subscription; tests that create clinics directly give them
// the standard one (Enterprise, active, no doctor limit, no end date).
import { ensureClinicSubscription } from "../lib/subscription.js";
export const subscribeClinics = async (...clinicIds) => {
  for (const id of clinicIds) await ensureClinicSubscription(prisma, id);
};
