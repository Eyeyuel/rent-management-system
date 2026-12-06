-- AlterTable
ALTER TABLE "Lease" ADD COLUMN "isUnderLitigation" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Lease" ADD COLUMN "litigationSince" DATETIME;
ALTER TABLE "Lease" ADD COLUMN "litigationNotes" TEXT;

-- CreateIndex
CREATE INDEX "Lease_isUnderLitigation_idx" ON "Lease"("isUnderLitigation");
