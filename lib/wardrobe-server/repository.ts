import { randomUUID } from "node:crypto";
import { Prisma, type Garment as GarmentRow, type PrismaClient } from "../../generated/prisma/client.ts";
import {
  parseGarmentInput, tagFields, textFields, WardrobeError, type GarmentInput,
  type TagField, type TextField, type WardrobeGarment,
} from "../studio/wardrobe-contract.ts";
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
  return {
    id: row.id,
    name,
    category,
    metadata: { ...metadata, originalImage: "/api/garments/" + row.id + "/image" },
    processingStatus: row.processingStatus,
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
    sleeveLength: details.sleeveLength ?? null,
    garmentLength: details.garmentLength ?? null,
    silhouette: details.silhouette ?? null,
    fit: details.fit ?? null,
    styleTags: details.styleTags ?? Prisma.DbNull,
    occasionTags: details.occasionTags ?? Prisma.DbNull,
  };
}

export function wardrobeRepository(db: PrismaClient, photos: OriginalPhotoStorage) {
  async function find(id: string) {
    const row = isGarmentId(id) && await db.garment.findUnique({ where: { id } });
    if (!row) throw new WardrobeError("Garment not found.", 404);
    return row;
  }

  async function clearDeletedPhoto(key: string) {
    try {
      await photos.remove(key);
      await db.pendingPhotoDeletion.deleteMany({ where: { key } });
    } catch (error) {
      console.error("Could not finish wardrobe photo cleanup.", error);
    }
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
      const pending = await db.pendingPhotoDeletion.findMany({ take: 100 });
      for (const { key } of pending) await clearDeletedPhoto(key);
      return rows.map(garmentResponse);
    },
    async get(id: string) {
      return garmentResponse(await find(id));
    },
    async create(file: File, input: unknown) {
      const details = parseGarmentInput(input);
      const { bytes, format, width, height } = await validateImage(file);
      const id = randomUUID();
      const key = id + "." + format;
      await photos.write(key, bytes);
      const row = await db.garment.create({
          data: {
            ...databaseFields(details), id, originalKey: key, originalMime: imageMimes[format],
            originalWidth: width, originalHeight: height,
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
      const values = databaseFields(parseGarmentInput(input, userFields(previous)));
      const data = Object.fromEntries(Object.entries(values).filter(([key]) => Object.hasOwn(input as object, key)));
      const row = await db.garment.update({ where: { id }, data }).catch(translateMissing);
      return garmentResponse(row);
    },
    async delete(id: string) {
      if (!isGarmentId(id)) throw new WardrobeError("Garment not found.", 404);
      const row = await db.garment.delete({ where: { id } }).catch(translateMissing);
      await clearDeletedPhoto(row.originalKey);
    },
    async original(id: string) {
      const row = await find(id);
      try {
        return { bytes: await photos.read(row.originalKey), mime: row.originalMime };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new WardrobeError("Photo not found.", 404);
        throw error;
      }
    },
  };
}

export function wardrobe() {
  return wardrobeRepository(database(), localPhotoStorage(wardrobePaths().originals));
}
