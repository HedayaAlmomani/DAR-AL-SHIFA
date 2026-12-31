-- SaaS subscriptions: plans, one subscription per clinic, and its history.

-- CreateTable
CREATE TABLE "Plan" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameAr" TEXT,
    "description" TEXT,
    "descriptionAr" TEXT,
    "maxDoctors" INTEGER,
    "monthlyPriceFils" INTEGER,
    "yearlyPriceFils" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Plan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subscription" (
    "id" SERIAL NOT NULL,
    "clinicId" INTEGER NOT NULL,
    "planId" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "billingCycle" TEXT NOT NULL DEFAULT 'MONTHLY',
    "doctorLimit" INTEGER,
    "trialEndsAt" TIMESTAMP(3),
    "currentPeriodStart" TIMESTAMP(3),
    "currentPeriodEnd" TIMESTAMP(3),
    "requestedPlanId" INTEGER,
    "requestedCycle" TEXT,
    "requestedAt" TIMESTAMP(3),
    "requestNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubscriptionEvent" (
    "id" SERIAL NOT NULL,
    "subscriptionId" INTEGER NOT NULL,
    "clinicId" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "actorType" TEXT NOT NULL,
    "actorId" INTEGER,
    "actorName" TEXT,
    "details" TEXT,
    "amountFils" INTEGER,
    "paymentMethod" TEXT,
    "paymentRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SubscriptionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Plan_code_key" ON "Plan"("code");
CREATE UNIQUE INDEX "Subscription_clinicId_key" ON "Subscription"("clinicId");
CREATE INDEX "Subscription_status_idx" ON "Subscription"("status");
CREATE INDEX "SubscriptionEvent_subscriptionId_createdAt_idx" ON "SubscriptionEvent"("subscriptionId", "createdAt");
CREATE INDEX "SubscriptionEvent_clinicId_idx" ON "SubscriptionEvent"("clinicId");

-- AddForeignKey
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "Plan"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Subscription" ADD CONSTRAINT "Subscription_requestedPlanId_fkey" FOREIGN KEY ("requestedPlanId") REFERENCES "Plan"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SubscriptionEvent" ADD CONSTRAINT "SubscriptionEvent_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The three launch plans. Prices are starting values (JOD, stored in fils);
-- platform admins change them under Admin → Plans.
INSERT INTO "Plan" ("code", "name", "nameAr", "description", "descriptionAr", "maxDoctors", "monthlyPriceFils", "yearlyPriceFils", "sortOrder")
VALUES
  ('starter', 'Starter', 'الأساسية',
   'For small practices taking bookings online.', 'للعيادات الصغيرة التي تستقبل الحجوزات عبر الإنترنت.',
   2, 25000, 250000, 1),
  ('professional', 'Professional', 'الاحترافية',
   'For growing clinics with several doctors.', 'للعيادات المتنامية التي تضم عدة أطباء.',
   5, 49000, 490000, 2),
  ('enterprise', 'Enterprise', 'المؤسسات',
   'For medical centres and groups. Doctor limit and price agreed with you.', 'للمراكز والمجموعات الطبية. يُتفق معك على عدد الأطباء والسعر.',
   NULL, NULL, NULL, 3)
ON CONFLICT ("code") DO NOTHING;

-- Clinics that existed before subscriptions keep working exactly as before:
-- Enterprise, active, no doctor limit and no end date.
INSERT INTO "Subscription" ("clinicId", "planId", "status", "billingCycle", "currentPeriodStart", "updatedAt")
SELECT c."id", p."id", 'ACTIVE', 'YEARLY', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Clinic" c
CROSS JOIN "Plan" p
WHERE p."code" = 'enterprise'
  AND NOT EXISTS (SELECT 1 FROM "Subscription" s WHERE s."clinicId" = c."id");

INSERT INTO "SubscriptionEvent" ("subscriptionId", "clinicId", "type", "actorType", "details")
SELECT s."id", s."clinicId", 'ACTIVATED', 'SYSTEM',
       'Existing clinic moved to the Enterprise plan with no doctor limit and no end date'
FROM "Subscription" s;
