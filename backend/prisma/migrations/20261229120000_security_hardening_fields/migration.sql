-- Session invalidation on password change / suspension
ALTER TABLE "Patient" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Doctor"  ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Admin"   ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- Doctor password reset support
ALTER TABLE "Doctor" ADD COLUMN "resetToken" TEXT;
ALTER TABLE "Doctor" ADD COLUMN "resetTokenExpiry" TIMESTAMP(3);

-- Store the money breakdown on the payment itself
ALTER TABLE "Payment" ADD COLUMN "serviceFee" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "Payment" ADD COLUMN "total"      DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "Payment" ADD COLUMN "refundedAt" TIMESTAMP(3);
