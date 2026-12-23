CREATE TRIGGER "invalidate_fitting_after_structure_change"
AFTER UPDATE OF "garmentLength", "fit", "silhouette", "neckline", "sleeveLength", "attributes" ON "Garment"
WHEN OLD."garmentLength" IS NOT NEW."garmentLength"
  OR OLD."fit" IS NOT NEW."fit"
  OR OLD."silhouette" IS NOT NEW."silhouette"
  OR OLD."neckline" IS NOT NEW."neckline"
  OR OLD."sleeveLength" IS NOT NEW."sleeveLength"
  OR json_extract(OLD."attributes", '$.garmentLength.value', '$.fit.value', '$.silhouette.value', '$.neckline.value', '$.sleeveLength.value', '$.sleeveType.value', '$.strapType.value')
     IS NOT json_extract(NEW."attributes", '$.garmentLength.value', '$.fit.value', '$.silhouette.value', '$.neckline.value', '$.sleeveLength.value', '$.sleeveType.value', '$.strapType.value')
BEGIN
    UPDATE "GarmentFitting" SET "stale" = true, "leaseToken" = NULL, "leaseUntil" = NULL
    WHERE "garmentId" = NEW."id";
END;
