-- CreateTable
CREATE TABLE "LeaseRenewal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "leaseId" TEXT NOT NULL,
    "previousEndDate" DATETIME NOT NULL,
    "newEndDate" DATETIME NOT NULL,
    "previousMonthlyRentCents" INTEGER NOT NULL,
    "newMonthlyRentCents" INTEGER NOT NULL,
    "notes" TEXT,
    "performedByUserId" TEXT,
    "renewedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LeaseRenewal_leaseId_fkey" FOREIGN KEY ("leaseId") REFERENCES "Lease" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LeaseRenewal_performedByUserId_fkey" FOREIGN KEY ("performedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "LeaseRenewal_leaseId_idx" ON "LeaseRenewal"("leaseId");

-- CreateIndex
CREATE INDEX "LeaseRenewal_renewedAt_idx" ON "LeaseRenewal"("renewedAt");
