-- Queue original photo removal in the same database statement as garment deletion.
CREATE TRIGGER "queue_original_photo_deletion"
AFTER DELETE ON "Garment"
BEGIN
    INSERT INTO "PendingPhotoDeletion" ("key") VALUES (OLD."originalKey");
END;
