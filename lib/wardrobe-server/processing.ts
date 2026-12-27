import { randomUUID } from "node:crypto";
import type { Prisma, PrismaClient } from "../../generated/prisma/client.ts";
import { WardrobeError } from "../studio/wardrobe-contract.ts";
import { clearDuePhotos, clearPhoto, type WardrobePhotoStores } from "./asset-cleanup.ts";
import { database } from "./database.ts";
import { validateImage } from "./images.ts";
import { wardrobePaths } from "./paths.ts";
import { isGarmentId, localPhotoStorage } from "./photo-storage.ts";
import { parseVisionResult } from "./vision-result.ts";

const assetVariants = ["processed", "thumbnail", "mask"] as const;
const leaseMs = 120_000;
const maxAttempts = 3;

export function processingRepository(db: PrismaClient, photos: WardrobePhotoStores) {
  async function claim() {
    const now = new Date();
    const expired = { processingStatus: "processing", leaseUntil: { lte: now } } as const;
    await db.garment.updateMany({
      where: { ...expired, processingAttempts: { gte: maxAttempts } },
      data: {
        processingStatus: "failed", processingError: "Processing was interrupted repeatedly. Retry this garment.",
        leaseUntil: null, leaseToken: null, queuedAt: null, recognitionOnly: false,
      },
    });
    const eligible: Prisma.GarmentWhereInput = {
      processingAttempts: { lt: maxAttempts },
      OR: [{ processingStatus: "pending", queuedAt: { not: null } }, expired],
    };
    const row = await db.garment.findFirst({ where: eligible,
      select: { id: true, recognitionOnly: true, modelInfo: true }, orderBy: { queuedAt: "asc" } });
    if (!row) return null;
    const lease = randomUUID();
    const { count } = await db.garment.updateMany({
      where: { id: row.id, recognitionOnly: row.recognitionOnly, ...eligible },
      data: {
        processingStatus: "processing", leaseToken: lease, leaseUntil: new Date(now.getTime() + leaseMs),
        processingAttempts: { increment: 1 }, processingError: null,
      },
    });
    const segmentation = (row.modelInfo as { segmentation?: string } | null)?.segmentation ?? "stored cutout";
    return count ? { id: row.id, lease, ...(row.recognitionOnly ? { recognitionOnly: true, segmentation } : {}) } : null;
  }

  async function enqueue(id: string, replaceManual: boolean, recognitionOnly = false) {
    if (!isGarmentId(id)) throw new WardrobeError("Garment not found.", 404);
    const { count } = await db.garment.updateMany({
      where: {
        id,
        ...(recognitionOnly ? { processedKey: { not: null }, maskKey: { not: null } } : {}),
        NOT: { OR: [{ processingStatus: "processing" }, { processingStatus: "pending", queuedAt: { not: null } }] },
      },
      data: {
        processingStatus: "pending", queuedAt: new Date(), processingAttempts: 0,
        leaseToken: null, leaseUntil: null, processingError: null, replaceManual, recognitionOnly,
      },
    });
    if (!count) {
      const row = await db.garment.findUnique({ where: { id }, select: { processedKey: true, maskKey: true } });
      if (!row) throw new WardrobeError("Garment not found.", 404);
      if (recognitionOnly && (!row.processedKey || !row.maskKey)) {
        throw new WardrobeError("Process the original photo before reanalysing its cutout.", 409);
      }
    }
    return { id, queued: count > 0 };
  }

  function leaseFilter(id: string, lease: string): Prisma.GarmentWhereInput {
    if (!isGarmentId(id) || !isGarmentId(lease)) throw new WardrobeError("Invalid processing job.", 400);
    return { id, leaseToken: lease, processingStatus: "processing", leaseUntil: { gt: new Date() } };
  }

  async function fail(id: string, lease: string, error: string) {
    if (!error.trim() || error.length > 400) throw new WardrobeError("Invalid processing error.");
    const { count } = await db.garment.updateMany({
      where: leaseFilter(id, lease),
      data: {
        processingStatus: "failed", processingError: error.trim(),
        leaseUntil: null, leaseToken: null, queuedAt: null, replaceManual: false, recognitionOnly: false,
      },
    });
    if (!count) throw new WardrobeError("The processing lease has expired.", 409);
  }

  async function finish(id: string, lease: string, result: unknown, files?: Record<(typeof assetVariants)[number], File>) {
    const where = { ...leaseFilter(id, lease), recognitionOnly: !files };
    if (!await db.garment.findFirst({ where, select: { id: true } })) {
      throw new WardrobeError("The processing lease has expired.", 409);
    }
    const analysis = parseVisionResult(result);
    const assets = [];
    if (files) {
      for (const variant of assetVariants) {
        const image = await validateImage(files[variant]);
        if (image.format !== "png" || Math.max(image.width, image.height) > (variant === "thumbnail" ? 360 : 1600)) {
          throw new WardrobeError("The vision service returned an invalid PNG output.", 422);
        }
        assets.push({ key: randomUUID() + ".png", ...image });
      }
    }
    const [processed, thumbnail, mask] = assets;
    if (processed && mask && (processed.width !== mask.width || processed.height !== mask.height)) {
      throw new WardrobeError("The processed photo and mask dimensions differ.", 422);
    }
    if (assets.length) {
      await db.pendingPhotoDeletion.createMany({
        data: assets.map(({ key }) => ({ key, kind: "derived", availableAfter: new Date(Date.now() + leaseMs * 2) })),
      });
    }
    const staged: string[] = [];
    try {
      for (const { key, bytes } of assets) {
        await photos.derived.write(key, bytes);
        staged.push(key);
      }
      for (let attempt = 0; attempt < 3; attempt++) {
        const previous = await db.garment.findFirst({
          where,
          select: { nameManual: true, categoryManual: true, replaceManual: true, prediction: true,
            palette: true, attributes: true, modelInfo: true, generatedName: true, processedAt: true },
        });
        if (!previous) break;
        const reviewed = analysis.prediction.reviewReason !== null;
        // A metadata-only refresh must never replace a confirmed choice.
        // Category ambiguity is already resolved by a manual classification.
        const confirmed = previous.categoryManual && analysis.prediction.reviewCode === "category" &&
          !analysis.prediction.containsWearer;
        const replace = !!files && previous.replaceManual && !reviewed && !analysis.prediction.containsWearer;
        const nameManual = previous.nameManual && !replace;
        const categoryManual = previous.categoryManual && !replace;
        const { count } = await db.garment.updateMany({
          where: { ...leaseFilter(id, lease), recognitionOnly: !files,
            nameManual: previous.nameManual, categoryManual: previous.categoryManual },
          data: {
            processingStatus: reviewed && !confirmed ? "needs_review" : "completed",
            processingError: null, processedAt: new Date(), generatedName: analysis.name,
            prediction: analysis.prediction, palette: analysis.palette, attributes: analysis.attributes, modelInfo: analysis.models,
            previousAnalysis: previous.prediction ? { prediction: previous.prediction, palette: previous.palette,
              attributes: previous.attributes, models: previous.modelInfo, generatedName: previous.generatedName,
              processedAt: previous.processedAt?.toISOString() ?? null } : undefined,
            name: nameManual || (reviewed && previous.prediction) ? undefined : analysis.name,
            category: categoryManual || reviewed ? undefined : analysis.prediction.category,
            subcategory: categoryManual || reviewed ? undefined : analysis.prediction.subcategory,
            processedKey: processed?.key, thumbnailKey: thumbnail?.key, maskKey: mask?.key,
            leaseUntil: null, leaseToken: null, queuedAt: null, replaceManual: false, recognitionOnly: false, nameManual, categoryManual,
          },
        });
        if (count) {
          await clearDuePhotos(db, photos).catch((error: unknown) => console.error("Deferred photo cleanup.", error));
          return;
        }
      }
      throw new WardrobeError("The processing lease has expired.", 409);
    } catch (error) {
      for (const key of staged) await clearPhoto(db, photos.derived, key);
      throw error;
    }
  }

  return { claim, enqueue, fail, finish };
}

export function processing() {
  const paths = wardrobePaths();
  return processingRepository(database(), {
    originals: localPhotoStorage(paths.originals),
    derived: localPhotoStorage(paths.derived),
  });
}
