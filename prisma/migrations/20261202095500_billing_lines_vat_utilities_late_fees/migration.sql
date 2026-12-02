-- CreateTable
CREATE TABLE "UtilityTemplate" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "buildingId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lineType" TEXT NOT NULL DEFAULT 'UTILITY',
    "billingMode" TEXT NOT NULL DEFAULT 'FIXED',
    "defaultAmountCents" INTEGER NOT NULL DEFAULT 0,
    "unitLabel" TEXT,
    "unitRateCents" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "UtilityTemplate_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LeaseUtilityConfig" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "leaseId" TEXT NOT NULL,
    "utilityTemplateId" TEXT,
    "name" TEXT NOT NULL,
    "lineType" TEXT NOT NULL DEFAULT 'UTILITY',
    "billingMode" TEXT NOT NULL DEFAULT 'FIXED',
    "fixedAmountCents" INTEGER NOT NULL DEFAULT 0,
    "unitLabel" TEXT,
    "unitRateCents" INTEGER NOT NULL DEFAULT 0,
    "lastMeterReading" REAL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LeaseUtilityConfig_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "LeaseUtilityConfig_utilityTemplateId_fkey" FOREIGN KEY ("utilityTemplateId") REFERENCES "UtilityTemplate" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ChargeLineItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "chargeId" TEXT NOT NULL,
    "leaseUtilityConfigId" TEXT,
    "lineType" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "quantity" REAL,
    "previousReading" REAL,
    "currentReading" REAL,
    "unitRateCents" INTEGER,
    "amountCents" INTEGER NOT NULL,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ChargeLineItem_chargeId_fkey" FOREIGN KEY ("chargeId") REFERENCES "RentCharge" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ChargeLineItem_leaseUtilityConfigId_fkey" FOREIGN KEY ("leaseUtilityConfigId") REFERENCES "LeaseUtilityConfig" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Building" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "totalFloors" INTEGER NOT NULL DEFAULT 1,
    "defaultVatEnabled" BOOLEAN NOT NULL DEFAULT false,
    "defaultWithholdingRateBps" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME
);
INSERT INTO "new_Building" ("address", "code", "createdAt", "deletedAt", "id", "name", "notes", "totalFloors", "updatedAt") SELECT "address", "code", "createdAt", "deletedAt", "id", "name", "notes", "totalFloors", "updatedAt" FROM "Building";
DROP TABLE "Building";
ALTER TABLE "new_Building" RENAME TO "Building";
CREATE UNIQUE INDEX "Building_code_key" ON "Building"("code");
CREATE INDEX "Building_name_idx" ON "Building"("name");
CREATE TABLE "new_Lease" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "leaseNumber" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "startDate" DATETIME NOT NULL,
    "endDate" DATETIME NOT NULL,
    "monthlyRentCents" INTEGER NOT NULL,
    "depositCents" INTEGER NOT NULL DEFAULT 0,
    "billingDay" INTEGER NOT NULL DEFAULT 1,
    "vatEnabled" BOOLEAN NOT NULL DEFAULT false,
    "withholdingRateBps" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "terminatedAt" DATETIME,
    "terminationReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "Lease_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Lease_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Lease" ("billingDay", "createdAt", "deletedAt", "depositCents", "endDate", "id", "leaseNumber", "monthlyRentCents", "notes", "roomId", "startDate", "status", "tenantId", "terminatedAt", "terminationReason", "updatedAt") SELECT "billingDay", "createdAt", "deletedAt", "depositCents", "endDate", "id", "leaseNumber", "monthlyRentCents", "notes", "roomId", "startDate", "status", "tenantId", "terminatedAt", "terminationReason", "updatedAt" FROM "Lease";
DROP TABLE "Lease";
ALTER TABLE "new_Lease" RENAME TO "Lease";
CREATE UNIQUE INDEX "Lease_leaseNumber_key" ON "Lease"("leaseNumber");
CREATE INDEX "Lease_roomId_idx" ON "Lease"("roomId");
CREATE INDEX "Lease_tenantId_idx" ON "Lease"("tenantId");
CREATE INDEX "Lease_status_idx" ON "Lease"("status");
CREATE TABLE "new_RentCharge" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "leaseId" TEXT NOT NULL,
    "periodMonth" TEXT NOT NULL,
    "dueDate" DATETIME NOT NULL,
    "baseRentCents" INTEGER NOT NULL DEFAULT 0,
    "utilitiesTotalCents" INTEGER NOT NULL DEFAULT 0,
    "lateFeeCents" INTEGER NOT NULL DEFAULT 0,
    "vatRateBps" INTEGER NOT NULL DEFAULT 0,
    "vatCents" INTEGER NOT NULL DEFAULT 0,
    "withholdingRateBps" INTEGER NOT NULL DEFAULT 0,
    "withholdingCents" INTEGER NOT NULL DEFAULT 0,
    "amountCents" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "lateFeeDecision" TEXT NOT NULL DEFAULT 'PENDING',
    "lateFeeDecisionAt" DATETIME,
    "lateFeeNote" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "RentCharge_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_RentCharge" ("amountCents", "baseRentCents", "createdAt", "dueDate", "id", "leaseId", "notes", "periodMonth", "status", "updatedAt") SELECT "amountCents", "amountCents", "createdAt", "dueDate", "id", "leaseId", "notes", "periodMonth", "status", "updatedAt" FROM "RentCharge";
DROP TABLE "RentCharge";
ALTER TABLE "new_RentCharge" RENAME TO "RentCharge";
CREATE INDEX "RentCharge_leaseId_idx" ON "RentCharge"("leaseId");
CREATE INDEX "RentCharge_dueDate_idx" ON "RentCharge"("dueDate");
CREATE INDEX "RentCharge_status_idx" ON "RentCharge"("status");
CREATE INDEX "RentCharge_lateFeeDecision_idx" ON "RentCharge"("lateFeeDecision");
CREATE UNIQUE INDEX "RentCharge_leaseId_periodMonth_key" ON "RentCharge"("leaseId", "periodMonth");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- Backfill initial BASE_RENT line items for legacy charges
INSERT INTO "ChargeLineItem" ("id", "chargeId", "lineType", "label", "amountCents", "createdAt", "updatedAt")
SELECT 'li_' || "id", "id", 'BASE_RENT', 'Monthly Rent', "amountCents", "createdAt", "updatedAt"
FROM "RentCharge"
WHERE "amountCents" > 0;

-- CreateIndex
CREATE INDEX "UtilityTemplate_buildingId_idx" ON "UtilityTemplate"("buildingId");

-- CreateIndex
CREATE INDEX "UtilityTemplate_isActive_idx" ON "UtilityTemplate"("isActive");

-- CreateIndex
CREATE INDEX "LeaseUtilityConfig_leaseId_idx" ON "LeaseUtilityConfig"("leaseId");

-- CreateIndex
CREATE INDEX "LeaseUtilityConfig_utilityTemplateId_idx" ON "LeaseUtilityConfig"("utilityTemplateId");

-- CreateIndex
CREATE INDEX "ChargeLineItem_chargeId_idx" ON "ChargeLineItem"("chargeId");

-- CreateIndex
CREATE INDEX "ChargeLineItem_leaseUtilityConfigId_idx" ON "ChargeLineItem"("leaseUtilityConfigId");
