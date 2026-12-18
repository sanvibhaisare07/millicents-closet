CREATE TABLE "GarmentFitting" (
    "garmentId" TEXT NOT NULL PRIMARY KEY,
    "revision" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "maskKey" TEXT NOT NULL,
    "profile" TEXT NOT NULL,
    "avatarVersion" TEXT NOT NULL,
    "algorithmVersion" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "correction" JSONB,
    "result" JSONB,
    "assetKey" TEXT,
    "error" TEXT,
    "requestedAt" DATETIME NOT NULL,
    "leaseToken" TEXT,
    "leaseUntil" DATETIME,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "GarmentFitting_garmentId_fkey" FOREIGN KEY ("garmentId") REFERENCES "Garment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "GarmentFitting_status_requestedAt_idx" ON "GarmentFitting"("status", "requestedAt");

CREATE TRIGGER "queue_fitting_asset_deletion" AFTER DELETE ON "GarmentFitting"
WHEN OLD."assetKey" IS NOT NULL
BEGIN
    INSERT OR IGNORE INTO "PendingPhotoDeletion" ("key", "kind") VALUES (OLD."assetKey", 'derived');
END;

CREATE TRIGGER "reconcile_fitting_asset" AFTER UPDATE OF "assetKey" ON "GarmentFitting"
BEGIN
    DELETE FROM "PendingPhotoDeletion" WHERE "key" = NEW."assetKey";
    INSERT OR IGNORE INTO "PendingPhotoDeletion" ("key", "kind")
    SELECT OLD."assetKey", 'derived' WHERE OLD."assetKey" IS NOT NULL AND OLD."assetKey" IS NOT NEW."assetKey";
END;

CREATE TRIGGER "invalidate_fitting_after_source_change" AFTER UPDATE OF "processedKey", "maskKey", "category", "subcategory" ON "Garment"
WHEN OLD."processedKey" IS NOT NEW."processedKey" OR OLD."maskKey" IS NOT NEW."maskKey"
     OR OLD."category" IS NOT NEW."category" OR OLD."subcategory" IS NOT NEW."subcategory"
BEGIN
    DELETE FROM "GarmentFitting" WHERE "garmentId" = NEW."id";
END;
