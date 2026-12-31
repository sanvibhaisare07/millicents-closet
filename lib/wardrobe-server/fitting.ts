import { randomUUID } from "node:crypto";
import sharp from "sharp";
import avatar from "../fitting/avatar.json" with { type: "json" };
import algorithm from "../fitting/engine.json" with { type: "json" };
import { fittingProfile, fittingSubtype, fittingRows, type FittingProfile, type FittingStatus, type FittingWorkerFailure,
  type GarmentFitProfile } from "../fitting/contract.ts";
import { Prisma, type GarmentFitting, type PrismaClient } from "../../generated/prisma/client.ts";
import { WardrobeError, type GarmentAnalysis } from "../studio/wardrobe-contract.ts";
import { clearDuePhotos, clearPhoto, type WardrobePhotoStores } from "./asset-cleanup.ts";
import { database } from "./database.ts";
import { validateImage } from "./images.ts";
import { wardrobePaths } from "./paths.ts";
import { isGarmentId, localPhotoStorage } from "./photo-storage.ts";

const leaseLength = 120_000;
const maximumAttempts = 3;
type Identity = ReturnType<typeof fitIdentity>;

function fitIdentity(profile: FittingProfile, sourceKey: string, maskKey: string) {
  return { profile, sourceKey, maskKey, avatarVersion: avatar.version,
    algorithmVersion: algorithm.versions[profile] };
}

function matchesInput(fit: GarmentFitting | null, identity: Identity) {
  return !!fit && !fit.stale && fit.profile === identity.profile && fit.sourceKey === identity.sourceKey &&
    fit.maskKey === identity.maskKey && fit.avatarVersion === identity.avatarVersion;
}

function matches(fit: GarmentFitting | null, identity: Identity) {
  if (!fit || !matchesInput(fit, identity)) return false;
  if (fit.algorithmVersion === identity.algorithmVersion) return true;
  // The jacket correction addresses missing sleeve roots. Keep existing
  // ready v7 jackets that already have the paired shoulder landmarks.
  const result = fit.result as { targetLandmarks?: { shoulder?: unknown; hip?: unknown; cuff?: unknown } } | null;
  // The upright collar adjustment only affects short coats with low cuffs.
  if (identity.profile === "coat" && identity.algorithmVersion === "coat-v8" &&
      fit.algorithmVersion === "outer-v7" && fit.status === "ready") {
    const marks = result?.targetLandmarks;
    return Array.isArray(marks?.hip) || Array.isArray(marks?.cuff);
  }
  const shoulders = result?.targetLandmarks?.shoulder;
  return identity.profile === "outer" && identity.algorithmVersion === "outer-v8" &&
    fit.algorithmVersion === "outer-v7" && fit.status === "ready" &&
    Array.isArray(shoulders) && shoulders.length === 2;
}

type Pair = [[number, number], [number, number]];
type Landmarks = Record<string, Pair>;

function landmarkRows(value: unknown, required: readonly string[], allowDetails = false): Landmarks {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new WardrobeError("Invalid fitting landmarks.");
  const rows = value as Record<string, unknown>;
  const names = Object.keys(rows);
  const details = required.includes("waistband") ? ["crotch", "knee", "openings", "bandBase", "upperHip", "shoulder"] : ["neckline", "strapAttachment", "hip", "cuff", "shoulder"];
  if (!required.every((name) => Object.hasOwn(rows, name)) ||
      names.some((name) => !required.includes(name) && !(allowDetails && details.includes(name)))) {
    throw new WardrobeError("The fitting landmarks do not match the profile.");
  }
  for (const pair of Object.values(rows)) {
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every((point: unknown) => Array.isArray(point) &&
        point.length === 2 && point.every((coordinate: unknown) => typeof coordinate === "number" &&
          Number.isFinite(coordinate) && coordinate >= 0 && coordinate <= 1)) || pair[0][0] >= pair[1][0]) {
      throw new WardrobeError("Each fitting row requires two ordered, normalized points.");
    }
  }
  return rows as Landmarks;
}

export function fittingRepository(db: PrismaClient, photos: WardrobePhotoStores) {
  async function input(id: string) {
    const garment = isGarmentId(id) && await db.garment.findUnique({ where: { id }, include: { garmentFitting: true } });
    if (!garment) throw new WardrobeError("Garment not found.", 404);
    if (garment.processingStatus === "failed") {
      return { state: { status: "unavailable", failureKind: "processing",
        message: "Photo processing failed. Retry processing in Wardrobe before fitting." } as FittingStatus };
    }
    if (!garment.category) {
      return { state: { status: "unavailable", failureKind: "metadata",
        message: "Confirm this garment’s category in Wardrobe before fitting." } as FittingStatus };
    }
    const attributes = garment.attributes as GarmentAnalysis["attributes"] | null;
    const prediction = garment.prediction as GarmentAnalysis["prediction"] | null;
    // Older masks sometimes treated a plain knit collar as a head.
    // The worker must positively identify the collar before fitting.
    const verifyCollar = !!prediction?.containsWearer && !prediction.reviewReason &&
      garment.category === "Tops" && garment.subcategory === "Tank Top" &&
      (garment.modelInfo as { recognition?: string } | null)?.recognition === "millicent-5.2";
    const subtype = fittingSubtype(garment.category, garment.subcategory, garment.categoryManual, prediction);
    const hints = {
      verifyCollar,
      recognition: prediction ? {
        review: prediction.reviewReason,
        candidates: prediction.scores?.slice(0, 2),
      } : null,
      category: garment.category, subcategory: subtype,
      garmentLength: garment.garmentLength ?? attributes?.garmentLength?.value,
      pattern: garment.pattern ?? attributes?.pattern?.value,
      fabric: garment.fabric, trim: attributes?.trim?.value,
      manualLength: Boolean(garment.garmentLength),
      fit: garment.fit ?? attributes?.fit?.value,
      silhouette: garment.silhouette ?? attributes?.silhouette?.value,
      neckline: garment.neckline ?? attributes?.neckline?.value,
      sleeveLength: garment.sleeveLength ?? attributes?.sleeveLength?.value,
      waistRise: garment.waistRise,
      sleeveType: garment.sleeveType ?? attributes?.sleeveType?.value, strapType: attributes?.strapType?.value,
    };
    const profile = fittingProfile(garment.category, subtype, hints);
    const previous = garment.garmentFitting;
    const message = prediction?.reviewReason;
    if (!profile) {
      const message = garment.category === "Tops" ?
        "This top type has no compatible fitting profile." :
        "This garment is available for outfit planning.";
      return { state: { status: "unsupported", failureKind: "structure", message } as FittingStatus };
    }
    if (garment.processingStatus !== "completed") {
      const review = garment.processingStatus === "needs_review";
      const message = review ? "Confirm this garment’s category in Wardrobe before fitting." :
        "Finish processing this photo in Wardrobe before fitting.";
      return { state: { status: "unavailable", profile, failureKind: review ? "metadata" : "processing", message } as FittingStatus };
    }
    if (!garment.processedKey || !garment.maskKey) {
      return { state: { status: "unavailable", profile, failureKind: "segmentation",
        message: "The cutout or mask is missing. Reprocess this photo in Wardrobe." } as FittingStatus };
    }
    if ((prediction?.containsWearer && !verifyCollar) || message?.includes("person wearing") || message?.includes("distinct foreground") ||
        message?.includes("multiple garments") || message?.includes("unsupported object")) {
      return { state: { status: "unavailable", profile, failureKind: "structure",
        message: "Try a front-facing photo of one garment by itself." } as FittingStatus };
    }
    const identity = fitIdentity(profile, garment.processedKey, garment.maskKey);
    const sourceVersion = identity.sourceKey;
    if (!previous || !matches(previous, identity)) {
      return { identity, previous, hints, state: { status: "idle", profile, sourceVersion } as FittingStatus };
    }
    if (previous.status === "ready" && (!previous.assetKey || !await photos.derived.exists(previous.assetKey))) {
      return { identity, previous, hints, state: { status: "failed", profile, sourceVersion, revision: previous.revision,
        failureKind: "asset", message: "The fitted image is missing. Retry fitting to rebuild it." } as FittingStatus };
    }
    const state: FittingStatus = {
      status: previous.status, profile, sourceVersion, revision: previous.revision,
      message: previous.error ?? undefined,
      failureKind: previous.status === "failed" ? (previous.result as { failureKind?: FittingWorkerFailure } | null)?.failureKind : undefined,
      result: previous.status === "ready" ? previous.result : undefined,
      asset: previous.status === "ready" && previous.assetKey ? `/api/garments/${id}/fitting?asset=${previous.revision}` : undefined,
    };
    if (state.status === "failed" && state.failureKind && !["asset", "worker"].includes(state.failureKind)) {
      state.needsInputChange = true;
    }
    return { identity, previous, hints, state };
  }

  async function request(id: string, retry = false, edit?: { sourceVersion: string; landmarks: unknown }, failedRevision?: string): Promise<FittingStatus> {
    for (let attempt = 0; attempt < 4; attempt++) {
      const { identity, previous, state } = await input(id);
      if (!identity) return state;
      if (edit && edit.sourceVersion !== identity.sourceKey) throw new WardrobeError("The processed photo changed. Inspect its current mask.", 409);
      const retryReady = retry && state.status === "ready" && failedRevision === state.revision;
      if (!edit && state.needsInputChange) return state;
      if (!edit && state.status !== "idle" && !(retry && state.status === "failed") && !retryReady) return state;
      const profile = identity.profile;
      // Source corrections survive a new target length, avatar or algorithm.
      const sameSource = previous?.profile === profile && previous.sourceKey === identity.sourceKey &&
        previous.maskKey === identity.maskKey;
      let correction = (sameSource ? previous.correction as Prisma.InputJsonValue | null : null) ?? Prisma.DbNull;
      if (edit) {
        correction = Prisma.DbNull;
        if (edit.landmarks !== null) {
          if (profile !== "tee" && profile !== "camisole" && profile !== "tank" && profile !== "strapless") {
            throw new WardrobeError("This profile uses automatically detected garment landmarks.", 422);
          }
          correction = landmarkRows(edit.landmarks, fittingRows[profile]);
        }
      }
      const data = {
        ...identity, revision: randomUUID(), status: "queued" as const, requestedAt: new Date(), correction,
        attempts: 0, stale: false, result: Prisma.DbNull, error: null, leaseUntil: null, leaseToken: null,
      };
      if (previous) {
        const { count } = await db.garmentFitting.updateMany({ where: { garmentId: id, revision: previous.revision, status: previous.status }, data });
        if (!count) continue;
      } else {
        try {
          await db.garmentFitting.create({ data: { garmentId: id, ...data } });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue;
          throw error;
        }
      }
      return (await input(id)).state;
    }
    throw new WardrobeError("The fitting request changed. Try selecting this garment again.", 409);
  }

  const expired = (now: Date) => ({ status: "fitting", leaseUntil: { lte: now } } as const);
  async function claim() {
    const now = new Date();
    await db.garmentFitting.updateMany({ where: { ...expired(now), attempts: { gte: maximumAttempts } }, data: {
      status: "failed", leaseToken: null, leaseUntil: null, error: "Fitting was interrupted repeatedly. Try again.",
      result: { failureKind: "worker" },
    } });
    const where: Prisma.GarmentFittingWhereInput = {
      attempts: { lt: maximumAttempts }, stale: false, avatarVersion: avatar.version,
      AND: [{ OR: Object.entries(algorithm.versions).map(([profile, algorithmVersion]) => ({ profile, algorithmVersion })) }],
      OR: [{ status: "queued" }, expired(now)],
    };
    const job = await db.garmentFitting.findFirst({ where, orderBy: { requestedAt: "asc" } });
    if (!job) return null;
    const active = await input(job.garmentId).catch((error: unknown) => {
      if (error instanceof WardrobeError && error.status === 404) return null;
      throw error;
    });
    const id = job.garmentId;
    if (!active?.identity || !matches(job, active.identity)) {
      if (active?.state.status !== "unavailable") await db.garmentFitting.deleteMany({ where: { garmentId: id, revision: job.revision, stale: false } });
      else await db.garmentFitting.updateMany({ where: { garmentId: id, revision: job.revision, ...where }, data: {
        status: "failed", error: "The source photo needs processing before fitting.", leaseToken: null, leaseUntil: null,
        result: { failureKind: "segmentation" },
      } });
      return null;
    }
    const lease = randomUUID();
    const { count } = await db.garmentFitting.updateMany({
      where: { ...where, garmentId: id, revision: job.revision },
      data: { status: "fitting", leaseToken: lease, leaseUntil: new Date(now.getTime() + leaseLength), attempts: { increment: 1 } },
    });
    return count ? { id, lease, profile: job.profile, correction: job.correction, hints: active.hints } : null;
  }

  function attachable(id: string, lease: string): Prisma.GarmentFittingWhereInput {
    if (!isGarmentId(id) || !isGarmentId(lease)) throw new WardrobeError("Invalid fitting job.");
    return { garmentId: id, stale: false, status: "fitting", leaseToken: lease, leaseUntil: { gt: new Date() },
      garment: { processingStatus: "completed" } };
  }

  async function fail(id: string, lease: string, message: string, failureKind?: FittingWorkerFailure) {
    if (!message.trim() || message.length > 400) throw new WardrobeError("Invalid fitting error.");
    const { count } = await db.garmentFitting.updateMany({ where: attachable(id, lease), data: {
      status: "failed", error: message.trim(), leaseToken: null, leaseUntil: null,
      result: failureKind ? { failureKind } : Prisma.DbNull,
    } });
    if (!count) throw new WardrobeError("The fitting lease has expired.", 409);
  }

  async function finish(id: string, lease: string, result: Record<string, unknown>, file: File) {
    const job = await db.garmentFitting.findFirst({
      where: attachable(id, lease), include: { garment: { select: { subcategory: true } } },
    });
    if (!job) throw new WardrobeError("The fitting lease has expired.", 409);
    if (!result || result.profile !== job.profile || result.avatarVersion !== job.avatarVersion ||
        result.algorithmVersion !== job.algorithmVersion || typeof result.elapsedMs !== "number" ||
        !Number.isFinite(result.elapsedMs) || result.elapsedMs < 0 || typeof result.processedAt !== "string" ||
        !Number.isFinite(Date.parse(result.processedAt)) || !["manual", "silhouette"].includes(String(result.landmarkMethod))) {
      throw new WardrobeError("The fitting result does not match this job.", 422);
    }
    const resolved = result.resolvedProfile ?? job.profile;
    const strappedCorset = job.profile === "strapless" && /corset/i.test(job.garment.subcategory ?? "") &&
      result.landmarkMethod === "silhouette" && (resolved === "camisole" || resolved === "tank");
    if (typeof resolved !== "string" || (!Object.hasOwn(fittingRows, resolved) &&
        !(resolved === "auto" && job.profile === "auto" && result.panelKind !== undefined)) ||
        (resolved !== job.profile && !strappedCorset && !(job.profile === "auto" && ["tee", "camisole", "tank", "strapless"].includes(resolved))
          && !(job.profile === "tank" && resolved === "tee"))) {
      throw new WardrobeError("The resolved garment structure does not match this fitting job.", 422);
    }
    let required: readonly string[] = fittingRows[resolved as GarmentFitProfile];
    if (result.panelKind === "strapped dress") {
      if (result.landmarkMethod !== "silhouette" || resolved !== job.profile ||
          !["dress", "mini-dress", "midi-dress", "maxi-dress"].includes(resolved)) {
        throw new WardrobeError("Unexpected dress panel for this fitting job.", 422);
      }
      required = [...fittingRows.dress, "shoulder", "underbust", "hip"];
    } else if (result.panelKind !== undefined) {
      if (result.landmarkMethod !== "silhouette" || resolved !== job.profile ||
          !["tee", "camisole", "auto", "strapless", "tank", "off-shoulder", "asymmetric"].includes(resolved) ||
          !["structured corset", "neck band", "halter", "one shoulder", "off shoulder", "cold shoulder", "peplum"].includes(String(result.panelKind))) {
        throw new WardrobeError("Unexpected bodice construction for this fitting job.", 422);
      }
      required = [...fittingRows.strapless, "underbust",
        ...(["cold shoulder", "peplum"].includes(String(result.panelKind)) ? ["shoulder"] : [])];
    }
    landmarkRows(result.sourceLandmarks, required, true);
    landmarkRows(result.targetLandmarks, required, true);
    const { bytes, format, width, height } = await validateImage(file);
    if (format !== "png" || width !== avatar.width || height !== avatar.height || !(await sharp(bytes).metadata()).hasAlpha) {
      throw new WardrobeError("The fitted layer must be a transparent PNG on the avatar canvas.", 422);
    }
    const key = `${randomUUID()}.png`;
    await db.pendingPhotoDeletion.create({ data: { key, kind: "derived", availableAfter: new Date(Date.now() + leaseLength * 2) } });
    try {
      await photos.derived.write(key, bytes);
      const { count } = await db.garmentFitting.updateMany({ where: attachable(id, lease), data: {
        assetKey: key, result: { ...result, garmentId: id } as Prisma.InputJsonValue,
        status: "ready", leaseToken: null, leaseUntil: null,
      } });
      if (!count) throw new WardrobeError("The fitting lease has expired.", 409);
    } catch (error) {
      await clearPhoto(db, photos.derived, key);
      throw error;
    }
    await clearDuePhotos(db, photos).catch((error: unknown) => console.error("Deferred fitting cleanup.", error));
  }

  return {
    status: async (id: string) => (await input(id)).state,
    request, claim, fail, finish,
    async asset(id: string, revision: string) {
      const { state, previous } = await input(id);
      if (state.status !== "ready" || revision !== state.revision || !previous?.assetKey) {
        throw new WardrobeError("Fitted preview not found.", 404);
      }
      return photos.derived.read(previous.assetKey).catch((error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") throw new WardrobeError("Fitted preview not found.", 404);
        throw error;
      });
    },
  };
}

export function fitting() {
  const paths = wardrobePaths();
  return fittingRepository(database(), { originals: localPhotoStorage(paths.originals), derived: localPhotoStorage(paths.derived) });
}
