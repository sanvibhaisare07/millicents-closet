-- CreateTable
CREATE TABLE "Garment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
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
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PendingPhotoDeletion" (
    "key" TEXT NOT NULL PRIMARY KEY
);

-- CreateIndex
CREATE UNIQUE INDEX "Garment_originalKey_key" ON "Garment"("originalKey");
