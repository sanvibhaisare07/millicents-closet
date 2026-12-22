-- Keep the earliest available foreground and opacity mask as an inseparable
-- pair. The first reprocess also covers wardrobes created before this migration.
CREATE TABLE "OriginalSegmentation" (
    "garmentId" TEXT NOT NULL PRIMARY KEY REFERENCES "Garment"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "processedKey" TEXT NOT NULL,
    "maskKey" TEXT NOT NULL,
    "modelInfo" JSONB,
    "processedAt" DATETIME
);

DROP TRIGGER "reconcile_processed_images";
CREATE TRIGGER "reconcile_processed_images"
AFTER UPDATE OF "processedKey", "thumbnailKey", "maskKey" ON "Garment"
BEGIN
    INSERT OR IGNORE INTO "OriginalSegmentation" ("garmentId", "processedKey", "maskKey", "modelInfo", "processedAt")
    SELECT OLD."id", OLD."processedKey", OLD."maskKey", OLD."modelInfo", OLD."processedAt"
    WHERE OLD."processedKey" IS NOT NULL AND OLD."maskKey" IS NOT NULL
      AND OLD."maskKey" IS NOT NEW."maskKey";

    DELETE FROM "PendingPhotoDeletion" WHERE "key" IN (NEW."processedKey", NEW."thumbnailKey", NEW."maskKey");
    INSERT OR IGNORE INTO "PendingPhotoDeletion" ("key", "kind")
    SELECT OLD."processedKey", 'derived' WHERE OLD."processedKey" IS NOT NULL AND OLD."processedKey" IS NOT NEW."processedKey"
      AND NOT EXISTS (SELECT 1 FROM "OriginalSegmentation" WHERE "garmentId" = OLD."id" AND "processedKey" = OLD."processedKey")
    UNION ALL SELECT OLD."thumbnailKey", 'derived' WHERE OLD."thumbnailKey" IS NOT NULL AND OLD."thumbnailKey" IS NOT NEW."thumbnailKey"
    UNION ALL SELECT OLD."maskKey", 'derived' WHERE OLD."maskKey" IS NOT NULL AND OLD."maskKey" IS NOT NEW."maskKey"
      AND NOT EXISTS (SELECT 1 FROM "OriginalSegmentation" WHERE "garmentId" = OLD."id" AND "maskKey" = OLD."maskKey");
END;

CREATE TRIGGER "release_original_segmentation" AFTER DELETE ON "OriginalSegmentation"
BEGIN
    INSERT OR IGNORE INTO "PendingPhotoDeletion" ("key", "kind")
    VALUES (OLD."processedKey", 'derived'), (OLD."maskKey", 'derived');
END;
