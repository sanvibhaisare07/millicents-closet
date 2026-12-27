import { garmentIntelligence } from "../studio/garment-intelligence.ts";
import { randomUUID } from "node:crypto";
import { Prisma, type Garment as GarmentRow, type PrismaClient } from "../../generated/prisma/client.ts";
import {
  parseGarmentInput, tagFields, textFields, WardrobeError, type GarmentInput,
  type GarmentAnalysis, type TagField, type TextField, type WardrobeGarment,
} from "../studio/wardrobe-contract.ts";
import { clearDuePhotos, clearPhoto } from "./asset-cleanup.ts";
import { database } from "./database.ts";
import { imageMimes, validateImage } from "./images.ts";
import { wardrobePaths } from "./paths.ts";
import { isGarmentId, localPhotoStorage, type OriginalPhotoStorage } from "./photo-storage.ts";

function userFields(row: GarmentRow): GarmentInput {
  const fields: GarmentInput = { name: row.name, category: row.category };
  for (const field of Object.keys(textFields) as TextField[]) {
    if (row[field] !== null) fields[field] = row[field];
  }
  for (const field of Object.keys(tagFields) as TagField[]) {
    const values = row[field];
    if (Array.isArray(values)) fields[field] = values.filter((value): value is string => typeof value === "string");
  }
  return fields;
}

function garmentResponse(row: GarmentRow): WardrobeGarment {
  const { name, category, ...metadata } = userFields(row);
  const prediction = row.prediction as GarmentAnalysis["prediction"] | null;
  const palette = row.palette as GarmentAnalysis["palette"] | null;
  const attributes = row.attributes as GarmentAnalysis["attributes"] | null;
  const models = row.modelInfo as GarmentAnalysis["models"] | null;
  const image = "/api/garments/" + row.id + "/image";
  const version = "&v=" + (row.processedAt?.getTime() ?? 0);
  return {
    id: row.id,
    intelligence: garmentIntelligence(row.id, { name, category, ...metadata }, {
      prediction: prediction ?? undefined, attributes: attributes ?? undefined,
      palette: palette ?? undefined, models: models ?? undefined,
    }, row),
    name,
    category,
    metadata: {
      ...metadata,
      colour: metadata.colour ?? palette?.[0]?.name,
      secondaryColours: metadata.secondaryColours ?? palette?.slice(1).map((colour) => colour.name),
      pattern: metadata.pattern ?? attributes?.pattern?.value,
      neckline: metadata.neckline ?? attributes?.neckline?.value,
      sleeveType: metadata.sleeveType ?? attributes?.sleeveType?.value,
      sleeveLength: metadata.sleeveLength ?? attributes?.sleeveLength?.value,
      garmentLength: metadata.garmentLength ?? attributes?.garmentLength?.value,
      silhouette: metadata.silhouette ?? attributes?.silhouette?.value,
      fit: metadata.fit ?? attributes?.fit?.value,
      styleTags: metadata.styleTags ?? (attributes?.style ? [attributes.style.value] : undefined),
      occasionTags: metadata.occasionTags ?? (attributes?.occasion ? [attributes.occasion.value] : undefined),
      originalImage: image,
      processedImage: row.processedKey ? image + "?variant=processed" + version : undefined,
      thumbnail: row.thumbnailKey ? image + "?variant=thumbnail" + version : undefined,
      segmentationMask: row.maskKey ? image + "?variant=mask" + version : undefined,
    },
    processingStatus: row.processingStatus,
    queued: row.queuedAt !== null,
    processingError: row.processingError ?? undefined,
    processedAt: row.processedAt?.toISOString(),
    generatedName: row.generatedName ?? undefined,
    analysis: prediction || models ? {
      prediction: prediction ?? undefined,
      palette: palette ?? undefined,
      attributes: attributes ?? undefined,
      models: models ?? undefined,
    } : undefined,
    previousAnalysis: (row.previousAnalysis ?? undefined) as WardrobeGarment["previousAnalysis"],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function databaseFields(details: GarmentInput) {
  return {
    name: details.name,
    category: details.category,
    subcategory: details.subcategory ?? null,
    colour: details.colour ?? null,
    secondaryColours: details.secondaryColours ?? Prisma.DbNull,
    pattern: details.pattern ?? null,
    fabric: details.fabric ?? null,
    neckline: details.neckline ?? null,
    sleeveType: details.sleeveType ?? null,
    waistRise: details.waistRise ?? null,
    sleeveLength: details.sleeveLength ?? null,
    garmentLength: details.garmentLength ?? null,
    silhouette: details.silhouette ?? null,
    fit: details.fit ?? null,
    styleTags: details.styleTags ?? Prisma.DbNull,
    occasionTags: details.occasionTags ?? Prisma.DbNull,
  };
}

export function wardrobeRepository(db: PrismaClient, photos: OriginalPhotoStorage, derived = photos) {
  async function find(id: string) {
    const row = isGarmentId(id) && await db.garment.findUnique({ where: { id } });
    if (!row) throw new WardrobeError("Garment not found.", 404);
    return row;
  }

  function translateMissing(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      throw new WardrobeError("Garment not found.", 404);
    }
    throw error;
  }

  return {
    async list() {
      const rows = await db.garment.findMany({ orderBy: [{ createdAt: "desc" }, { id: "asc" }] });
      await clearDuePhotos(db, { originals: photos, derived });
      return rows.map(garmentResponse);
    },
    async get(id: string) {
      return garmentResponse(await find(id));
    },
    async create(file: File, input: unknown) {
      const details = parseGarmentInput(input, { name: "New garment", category: null });
      const { bytes, format, width, height } = await validateImage(file);
      const id = randomUUID();
      const key = id + "." + format;
      await photos.write(key, bytes);
      const row = await db.garment.create({
          data: {
            ...databaseFields(details), id, originalKey: key, originalMime: imageMimes[format],
            originalWidth: width, originalHeight: height,
            nameManual: Object.hasOwn(input as object, "name"),
            categoryManual: details.category !== null,
            queuedAt: new Date(),
          },
      }).catch(async (error: unknown) => {
        try {
          await photos.remove(key);
        } catch (cleanupError) {
          console.error("Could not remove an uncommitted wardrobe photo.", cleanupError);
          await db.pendingPhotoDeletion.upsert({ where: { key }, create: { key }, update: {} })
            .catch((queueError: unknown) => console.error("Could not queue uncommitted photo cleanup.", queueError));
        }
        throw error;
      });
      return garmentResponse(row);
    },
    async update(id: string, input: unknown) {
      const previous = await find(id);
      const details = parseGarmentInput(input, userFields(previous));
      const values = databaseFields(details);
      const data: Prisma.GarmentUpdateInput = Object.fromEntries(
        Object.entries(values).filter(([key]) => Object.hasOwn(input as object, key)),
      );
      if (Object.hasOwn(data, "name")) data.nameManual = true;
      if (Object.hasOwn(data, "category") || Object.hasOwn(data, "subcategory")) data.categoryManual = details.category !== null;
      if (previous.processingStatus === "needs_review" && Object.hasOwn(data, "category") && details.category) {
        data.processingStatus = "completed";
      }
      const row = await db.garment.update({ where: { id }, data }).catch(translateMissing);
      return garmentResponse(row);
    },
    async delete(id: string) {
      if (!isGarmentId(id)) throw new WardrobeError("Garment not found.", 404);
      const row = await db.garment.delete({ where: { id } }).catch(translateMissing);
      await clearPhoto(db, photos, row.originalKey);
      for (const key of [row.processedKey, row.thumbnailKey, row.maskKey]) {
        if (key) await clearPhoto(db, derived, key);
      }
    },
    async image(id: string, variant: string) {
      const row = await find(id);
      const key = ({ original: row.originalKey, processed: row.processedKey, thumbnail: row.thumbnailKey, mask: row.maskKey })
        [variant as "original" | "processed" | "thumbnail" | "mask"];
      if (!["original", "processed", "thumbnail", "mask"].includes(variant) || !key) {
        throw new WardrobeError("Photo not found.", 404);
      }
      const storage = variant === "original" ? photos : derived;
      try {
        return { bytes: await storage.read(key), mime: variant === "original" ? row.originalMime : "image/png" };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new WardrobeError("Photo not found.", 404);
        throw error;
      }
    },
  };
}

export function wardrobe() {
  const paths = wardrobePaths();
  return wardrobeRepository(database(), localPhotoStorage(paths.originals), localPhotoStorage(paths.derived));
}
