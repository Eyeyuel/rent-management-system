-- Normalize legacy LATE_FEE line items and PARTIAL charge statuses before table cleanup
UPDATE "ChargeLineItem"
SET "lineType" = 'SERVICE_FEE'
WHERE "lineType" = 'LATE_FEE';

UPDATE "RentCharge"
SET "status" = 'OPEN'
WHERE "status" = 'PARTIAL';

-- RedefineTables: drop unused late-fee columns and index from RentCharge
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_RentCharge" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "leaseId" TEXT NOT NULL,
    "periodMonth" TEXT NOT NULL,
    "dueDate" DATETIME NOT NULL,
    "baseRentCents" INTEGER NOT NULL DEFAULT 0,
    "utilitiesTotalCents" INTEGER NOT NULL DEFAULT 0,
    "vatRateBps" INTEGER NOT NULL DEFAULT 0,
    "vatCents" INTEGER NOT NULL DEFAULT 0,
    "withholdingRateBps" INTEGER NOT NULL DEFAULT 0,
    "withholdingCents" INTEGER NOT NULL DEFAULT 0,
    "amountCents" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RentCharge_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "new_RentCharge" (
    "id",
    "leaseId",
    "periodMonth",
    "dueDate",
    "baseRentCents",
    "utilitiesTotalCents",
    "vatRateBps",
    "vatCents",
    "withholdingRateBps",
    "withholdingCents",
    "amountCents",
    "status",
    "notes",
    "createdAt",
    "updatedAt"
)
SELECT
    "id",
    "leaseId",
    "periodMonth",
    "dueDate",
    "baseRentCents",
    "utilitiesTotalCents",
    "vatRateBps",
    "vatCents",
    "withholdingRateBps",
    "withholdingCents",
    "amountCents",
    "status",
    "notes",
    "createdAt",
    "updatedAt"
FROM "RentCharge";

DROP TABLE "RentCharge";
ALTER TABLE "new_RentCharge" RENAME TO "RentCharge";

CREATE UNIQUE INDEX "RentCharge_leaseId_periodMonth_key" ON "RentCharge"("leaseId", "periodMonth");
CREATE INDEX "RentCharge_leaseId_idx" ON "RentCharge"("leaseId");
CREATE INDEX "RentCharge_dueDate_idx" ON "RentCharge"("dueDate");
CREATE INDEX "RentCharge_status_idx" ON "RentCharge"("status");

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
