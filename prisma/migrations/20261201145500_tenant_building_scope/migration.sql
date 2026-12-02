-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Tenant" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "buildingId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "idNumber" TEXT,
    "emergencyContact" TEXT,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "Tenant_buildingId_fkey" FOREIGN KEY ("buildingId") REFERENCES "Building" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_Tenant" ("buildingId", "createdAt", "deletedAt", "email", "emergencyContact", "fullName", "id", "idNumber", "isActive", "notes", "phone", "updatedAt")
SELECT
    COALESCE(
        (
            SELECT r."buildingId"
            FROM "Lease" l
            JOIN "Room" r ON l."roomId" = r."id"
            WHERE l."tenantId" = "Tenant"."id"
            ORDER BY l."createdAt" ASC
            LIMIT 1
        ),
        (
            SELECT b."id"
            FROM "Building" b
            WHERE b."deletedAt" IS NULL
            ORDER BY b."createdAt" ASC
            LIMIT 1
        )
    ),
    "createdAt",
    "deletedAt",
    "email",
    "emergencyContact",
    "fullName",
    "id",
    "idNumber",
    "isActive",
    "notes",
    "phone",
    "updatedAt"
FROM "Tenant";
DROP TABLE "Tenant";
ALTER TABLE "new_Tenant" RENAME TO "Tenant";
CREATE INDEX "Tenant_buildingId_idx" ON "Tenant"("buildingId");
CREATE INDEX "Tenant_fullName_idx" ON "Tenant"("fullName");
CREATE INDEX "Tenant_phone_idx" ON "Tenant"("phone");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
