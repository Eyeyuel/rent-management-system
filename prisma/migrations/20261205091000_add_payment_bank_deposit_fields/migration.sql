-- AlterTable
ALTER TABLE "PaymentEntry" ADD COLUMN "bankName" TEXT;
ALTER TABLE "PaymentEntry" ADD COLUMN "chequeNumber" TEXT;
ALTER TABLE "PaymentEntry" ADD COLUMN "depositDate" DATETIME;
