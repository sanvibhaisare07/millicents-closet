ALTER TABLE "Garment" ADD COLUMN "sleeveType" TEXT;
ALTER TABLE "Garment" ADD COLUMN "waistRise" TEXT;

CREATE TRIGGER "invalidate_fit_overrides"
AFTER UPDATE OF "sleeveType", "waistRise", "fabric", "pattern" ON "Garment"
WHEN OLD."sleeveType" IS NOT NEW."sleeveType"
  OR OLD."waistRise" IS NOT NEW."waistRise"
  OR OLD."fabric" IS NOT NEW."fabric"
  OR OLD."pattern" IS NOT NEW."pattern"
BEGIN
    UPDATE "GarmentFitting" SET "stale" = true, "leaseToken" = NULL, "leaseUntil" = NULL
    WHERE "garmentId" = NEW."id";
END;
