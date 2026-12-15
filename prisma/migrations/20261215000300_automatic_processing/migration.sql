-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Garment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "subcategory" TEXT,
    "originalKey" TEXT NOT NULL,
    "originalMime" TEXT NOT NULL,
    "originalWidth" INTEGER NOT NULL,
    "originalHeight" INTEGER NOT NULL,
    "processedKey" TEXT,
    "thumbnailKey" TEXT,
    "maskKey" TEXT,
    "colour" TEXT,
    "secondaryColours" JSONB,
    "pattern" TEXT,
    "fabric" TEXT,
    "neckline" TEXT,
    "sleeveLength" TEXT,
    "garmentLength" TEXT,
    "silhouette" TEXT,
    "fit" TEXT,
    "styleTags" JSONB,
    "occasionTags" JSONB,
    "landmarks" JSONB,
    "fitting" JSONB,
    "processingStatus" TEXT NOT NULL DEFAULT 'pending',
    "queuedAt" DATETIME,
    "leaseUntil" DATETIME,
    "leaseToken" TEXT,
    "processingAttempts" INTEGER NOT NULL DEFAULT 0,
    "processingError" TEXT,
    "processedAt" DATETIME,
    "generatedName" TEXT,
    "nameManual" BOOLEAN NOT NULL DEFAULT true,
    "categoryManual" BOOLEAN NOT NULL DEFAULT true,
    "replaceManual" BOOLEAN NOT NULL DEFAULT false,
    "prediction" JSONB,
    "palette" JSONB,
    "attributes" JSONB,
    "modelInfo" JSONB,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Garment" ("category", "colour", "createdAt", "fabric", "fit", "fitting", "garmentLength", "id", "landmarks", "maskKey", "name", "neckline", "occasionTags", "originalHeight", "originalKey", "originalMime", "originalWidth", "pattern", "processedKey", "processingStatus", "secondaryColours", "silhouette", "sleeveLength", "styleTags", "subcategory", "thumbnailKey", "updatedAt") SELECT "category", "colour", "createdAt", "fabric", "fit", "fitting", "garmentLength", "id", "landmarks", "maskKey", "name", "neckline", "occasionTags", "originalHeight", "originalKey", "originalMime", "originalWidth", "pattern", "processedKey", "processingStatus", "secondaryColours", "silhouette", "sleeveLength", "styleTags", "subcategory", "thumbnailKey", "updatedAt" FROM "Garment";
DROP TABLE "Garment";
ALTER TABLE "new_Garment" RENAME TO "Garment";
CREATE UNIQUE INDEX "Garment_originalKey_key" ON "Garment"("originalKey");
CREATE INDEX "Garment_processingStatus_queuedAt_idx" ON "Garment"("processingStatus", "queuedAt");
CREATE TABLE "new_PendingPhotoDeletion" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "kind" TEXT NOT NULL DEFAULT 'original',
    "availableAfter" DATETIME
);
INSERT INTO "new_PendingPhotoDeletion" ("key") SELECT "key" FROM "PendingPhotoDeletion";
DROP TABLE "PendingPhotoDeletion";
ALTER TABLE "new_PendingPhotoDeletion" RENAME TO "PendingPhotoDeletion";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- The table rebuild drops the old cleanup trigger. Reserve job outputs until committed.
CREATE TRIGGER "queue_garment_photo_deletion"
AFTER DELETE ON "Garment"
BEGIN
    INSERT OR IGNORE INTO "PendingPhotoDeletion" ("key") VALUES (OLD."originalKey");
    INSERT OR IGNORE INTO "PendingPhotoDeletion" ("key", "kind")
    SELECT OLD."processedKey", 'derived' WHERE OLD."processedKey" IS NOT NULL
    UNION ALL SELECT OLD."thumbnailKey", 'derived' WHERE OLD."thumbnailKey" IS NOT NULL
    UNION ALL SELECT OLD."maskKey", 'derived' WHERE OLD."maskKey" IS NOT NULL;
END;

CREATE TRIGGER "reconcile_processed_images"
AFTER UPDATE OF "processedKey", "thumbnailKey", "maskKey" ON "Garment"
BEGIN
    DELETE FROM "PendingPhotoDeletion" WHERE "key" IN (NEW."processedKey", NEW."thumbnailKey", NEW."maskKey");
    INSERT OR IGNORE INTO "PendingPhotoDeletion" ("key", "kind")
    SELECT OLD."processedKey", 'derived' WHERE OLD."processedKey" IS NOT NULL AND OLD."processedKey" IS NOT NEW."processedKey"
    UNION ALL SELECT OLD."thumbnailKey", 'derived' WHERE OLD."thumbnailKey" IS NOT NULL AND OLD."thumbnailKey" IS NOT NEW."thumbnailKey"
    UNION ALL SELECT OLD."maskKey", 'derived' WHERE OLD."maskKey" IS NOT NULL AND OLD."maskKey" IS NOT NEW."maskKey";
END;
