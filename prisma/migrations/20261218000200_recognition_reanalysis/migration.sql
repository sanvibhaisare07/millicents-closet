ALTER TABLE "Garment" ADD COLUMN "previousAnalysis" JSONB;
ALTER TABLE "Garment" ADD COLUMN "recognitionOnly" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "GarmentFitting" ADD COLUMN "stale" BOOLEAN NOT NULL DEFAULT false;

DROP TRIGGER "invalidate_fitting_after_source_change";
CREATE TRIGGER "invalidate_fitting_after_source_change" AFTER UPDATE OF "processedKey", "maskKey", "category", "subcategory" ON "Garment"
WHEN OLD."processedKey" IS NOT NEW."processedKey" OR OLD."maskKey" IS NOT NEW."maskKey"
     OR OLD."category" IS NOT NEW."category" OR OLD."subcategory" IS NOT NEW."subcategory"
BEGIN
    UPDATE "GarmentFitting" SET "stale" = true, "leaseToken" = NULL, "leaseUntil" = NULL
    WHERE "garmentId" = NEW."id";
END;
