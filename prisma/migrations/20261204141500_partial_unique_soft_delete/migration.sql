-- Replace table-wide unique indexes with SQLite partial unique indexes scoped to active rows
-- so deleted room numbers and building codes can be reused while preserving soft-deleted records.
DROP INDEX "Building_code_key";
DROP INDEX "Room_buildingId_roomNumber_key";

CREATE UNIQUE INDEX "Building_code_active_key" ON "Building"("code") WHERE "deletedAt" IS NULL;
CREATE UNIQUE INDEX "Room_buildingId_roomNumber_active_key" ON "Room"("buildingId", "roomNumber") WHERE "deletedAt" IS NULL;
CREATE INDEX "Building_code_idx" ON "Building"("code");
CREATE INDEX "Room_buildingId_roomNumber_idx" ON "Room"("buildingId", "roomNumber");
