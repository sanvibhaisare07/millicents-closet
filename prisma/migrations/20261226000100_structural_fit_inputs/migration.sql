-- Semantic reruns with identical fit inputs should keep their preview.
CREATE TRIGGER "invalidate_structural_fit_inputs"
AFTER UPDATE OF "originalKey", "attributes", "modelInfo", "prediction" ON "Garment"
WHEN OLD."originalKey" IS NOT NEW."originalKey"
 OR json_extract(OLD."attributes", '$.pattern.value', '$.trim.value', '$.construction.value')
    IS NOT json_extract(NEW."attributes", '$.pattern.value', '$.trim.value', '$.construction.value')
 OR json_extract(OLD."modelInfo", '$.segmentation') IS NOT json_extract(NEW."modelInfo", '$.segmentation')
 OR json_extract(OLD."prediction", '$.containsWearer', '$.reviewReason')
    IS NOT json_extract(NEW."prediction", '$.containsWearer', '$.reviewReason')
BEGIN
    UPDATE "GarmentFitting" SET "stale" = true, "leaseToken" = NULL, "leaseUntil" = NULL
    WHERE "garmentId" = NEW."id";
END;
