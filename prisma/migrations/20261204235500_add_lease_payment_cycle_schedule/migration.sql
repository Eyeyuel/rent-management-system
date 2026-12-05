-- Add lease payment cycle frequency & pre-scheduled invoice period tracking
ALTER TABLE "Lease" ADD COLUMN "paymentFrequencyMonths" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "LeaseRenewal" ADD COLUMN "previousPaymentFrequencyMonths" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "LeaseRenewal" ADD COLUMN "newPaymentFrequencyMonths" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "RentCharge" ADD COLUMN "cycleMonths" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "RentCharge" ADD COLUMN "periodStartDate" DATETIME;
ALTER TABLE "RentCharge" ADD COLUMN "periodEndDate" DATETIME;

UPDATE "RentCharge"
SET "periodStartDate" = "dueDate"
WHERE "periodStartDate" IS NULL;
