import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import sharp from "sharp";
import { availableLayers, filterGarments } from "../lib/studio/outfits.ts";
import { database } from "../lib/wardrobe-server/database.ts";
import { wardrobePaths } from "../lib/wardrobe-server/paths.ts";
import { localPhotoStorage } from "../lib/wardrobe-server/photo-storage.ts";
import { processingRepository } from "../lib/wardrobe-server/processing.ts";
import { wardrobeRepository } from "../lib/wardrobe-server/repository.ts";
import { fittingRepository } from "../lib/wardrobe-server/fitting.ts";
import avatar from "../lib/fitting/avatar.json" with { type: "json" };
import algorithm from "../lib/fitting/engine.json" with { type: "json" };
import { fittingRows } from "../lib/fitting/contract.ts";

const sample = { name: "Ivory shirt", category: "Tops" };
const image = () => sharp({ create: { width: 24, height: 24, channels: 4, background: "#ffff0080" } });
const photo = (bytes) => new File([bytes], "shirt.png", { type: "image/png" });
const db = database();

try {
  const storage = localPhotoStorage(wardrobePaths().originals);
  const derived = localPhotoStorage(wardrobePaths().derived);
  const repo = wardrobeRepository(db, storage, derived);
  const bytes = await image().png().toBuffer();
  const garment = await repo.create(photo(bytes), { ...sample, fabric: "cotton", occasionTags: ["Work"] });
  assert.equal(garment.processingStatus, "pending");
  assert.equal(garment.metadata.processedImage, undefined);
  assert.equal(garment.metadata.thumbnail, undefined);
  assert.equal(garment.metadata.originalImage, "/api/garments/" + garment.id + "/image");
  assert.equal(await sharp((await repo.image(garment.id, "original")).bytes).metadata().then(info => info.hasAlpha), true);
  assert.deepEqual((await repo.image(garment.id, "original")).bytes, bytes);
  assert.deepEqual(filterGarments(await repo.list(), "Tops", "WORK"), [garment]);

  await db.$disconnect();
  assert.deepEqual(await repo.get(garment.id), garment);
  const updated = await repo.update(garment.id, { category: "Outerwear", fabric: null, styleTags: ["Vintage"] });
  assert.equal(updated.category, "Outerwear");
  assert.equal(updated.metadata.fabric, undefined);
  assert.deepEqual(updated.metadata.styleTags, ["Vintage"]);
  assert.deepEqual(availableLayers({ Tops: garment.id, Outerwear: "missing" }, new Map([[updated.id, updated]])), {});

  await db.$executeRawUnsafe("CREATE TRIGGER fail_upload BEFORE INSERT ON Garment BEGIN SELECT RAISE(ABORT, 'upload rejected'); END");
  await assert.rejects(repo.create(photo(bytes), sample));
  assert.equal((await readdir(wardrobePaths().originals)).length, 1);
  await db.$executeRawUnsafe("DROP TRIGGER fail_upload");

  const failing = wardrobeRepository(db, { ...storage, remove: async () => { throw Error("File temporarily locked"); } }, derived);
  await failing.delete(garment.id);
  await assert.rejects(repo.image(garment.id, "original"), { status: 404 });
  assert.equal(await db.pendingPhotoDeletion.count(), 1);
  assert.deepEqual(await repo.list(), []);
  assert.deepEqual(await readdir(wardrobePaths().originals), []);
  assert.equal(await db.pendingPhotoDeletion.count(), 0);
  await assert.rejects(storage.write("../invalid.png", bytes), /Invalid photo storage key/);

  const queue = processingRepository(db, { originals: storage, derived });
  const automatic = await repo.create(photo(bytes), {});
  assert.equal(automatic.category, null);
  assert.equal(automatic.queued, true);
  assert.deepEqual(await queue.enqueue(automatic.id, false), { id: automatic.id, queued: false });
  const claims = await Promise.all([queue.claim(), queue.claim()]);
  const job = claims.find(Boolean);
  assert.equal(claims.filter(Boolean).length, 1);
  assert.equal(job.id, automatic.id);
  await db.garment.update({ where: { id: job.id }, data: { leaseUntil: new Date(0) } });
  const reclaimed = await queue.claim();
  assert.equal(reclaimed.id, job.id);
  await assert.rejects(queue.fail(job.id, job.lease, "Expired worker"), { status: 409 });

  const files = { processed: photo(bytes), thumbnail: photo(bytes), mask: photo(bytes) };
  const recognition = {
    name: "Blue Jeans",
    prediction: { category: "Bottoms", subcategory: "Jeans", reviewReason: null, scores: [] },
    palette: [{ name: "Blue", hex: "#315BA5", proportion: 0.9 }],
    attributes: {},
    models: { segmentation: "test", classification: "test", attributePolicy: "test", colour: "test" },
  };
  await queue.finish(job.id, reclaimed.lease, recognition, files);
  const recognized = await repo.get(job.id);
  const initial = await db.garment.findUniqueOrThrow({ where: { id: job.id } });
  assert.equal(recognized.category, "Bottoms");
  assert.equal(recognized.name, "Blue Jeans");
  assert.equal(recognized.metadata.colour, "Blue");
  assert.deepEqual(recognized.analysis.palette, recognition.palette);
  assert.ok(recognized.metadata.thumbnail.includes("variant=thumbnail"));
  assert.deepEqual((await repo.image(job.id, "processed")).bytes, bytes);

  await repo.update(job.id, { name: "My trousers", category: "Bottoms", subcategory: "Trousers", colour: "Indigo" });
  await queue.enqueue(job.id, false);
  const retry = await queue.claim();
  const updatedAnalysis = { ...recognition, palette: [{ name: "Navy", family: "Blue", hex: "#213250", proportion: 0.9 }] };
  await queue.finish(job.id, retry.lease, updatedAnalysis, files);
  const reprocessed = await repo.get(job.id);
  assert.equal(reprocessed.name, "My trousers");
  assert.equal(reprocessed.metadata.subcategory, "Trousers");
  assert.equal(reprocessed.metadata.colour, "Indigo");
  assert.deepEqual(reprocessed.analysis.palette, updatedAnalysis.palette);
  const archive = await db.originalSegmentation.findUniqueOrThrow({ where: { garmentId: job.id } });
  assert.equal(archive.maskKey, initial.maskKey);
  assert.equal(archive.processedKey, initial.processedKey);
  assert.deepEqual(await derived.read(archive.maskKey), bytes);
  assert.equal((await readdir(wardrobePaths().derived)).length, 5);

  await queue.enqueue(job.id, true);
  const replacement = await queue.claim();
  await queue.finish(job.id, replacement.lease, recognition, files);
  assert.equal((await readdir(wardrobePaths().derived)).length, 5);
  assert.deepEqual(await derived.read(archive.processedKey), bytes);
  assert.equal((await repo.get(job.id)).name, "Blue Jeans");
  assert.equal((await repo.get(job.id)).metadata.subcategory, "Jeans");
  const fitting = fittingRepository(db, { originals: storage, derived });
  assert.equal((await fitting.request(job.id)).profile, "pants");
  await repo.update(job.id, { category: "Tops", subcategory: "Camisole" });
  const requests = await Promise.all([fitting.request(job.id), fitting.request(job.id)]);
  assert.equal(requests[0].revision, requests[1].revision);
  const fittingClaims = (await Promise.all([fitting.claim(), fitting.claim()])).filter(Boolean);
  assert.equal(fittingClaims.length, 1);
  const fittingJob = fittingClaims[0];
  assert.equal(fittingJob.profile, "camisole");
  await fitting.fail(job.id, fittingJob.lease, "The mask could not be fitted", "landmarks");
  assert.equal((await fitting.request(job.id)).status, "failed");
  assert.equal((await fitting.status(job.id)).failureKind, "landmarks");
  const unchanged = await fitting.request(job.id, true);
  assert.equal(unchanged.needsInputChange, true);
  assert.equal(unchanged.revision, requests[0].revision);
  assert.equal(await fitting.claim(), null);
  await repo.update(job.id, { neckline: "Scoop" });
  assert.equal((await fitting.request(job.id, true)).status, "queued");
  const secondFit = await fitting.claim();
  const landmarks = Object.fromEntries(fittingRows.camisole.map((name, i) => [name, [[.2, .1 + i * .1], [.8, .1 + i * .1]]]));
  const result = { profile: "camisole", avatarVersion: avatar.version, algorithmVersion: algorithm.versions.camisole, elapsedMs: 100,
    processedAt: new Date().toISOString(), landmarkMethod: "silhouette", sourceLandmarks: landmarks, targetLandmarks: landmarks };
  const overlay = await sharp({ create: { width: avatar.width, height: avatar.height, channels: 4, background: "#87654302" } }).png().toBuffer();
  await fitting.finish(job.id, secondFit.lease, result, photo(overlay));
  const ready = await fitting.request(job.id);
  assert.equal(ready.status, "ready");
  assert.equal(await fitting.claim(), null);
  assert.deepEqual(await fitting.asset(job.id, ready.revision), overlay);
  await repo.update(job.id, { name: "My silk top", colour: "Indigo" });
  const pixelsBefore = await db.garment.findUniqueOrThrow({ where: { id: job.id } });
  const activeFit = await db.garmentFitting.findUniqueOrThrow({ where: { garmentId: job.id } });
  assert.equal((await queue.enqueue(job.id, false, true)).queued, true);
  assert.equal((await queue.enqueue(job.id, false, true)).queued, false);
  const semanticJob = await queue.claim();
  assert.equal(semanticJob.recognitionOnly, true);
  assert.equal(semanticJob.segmentation, "test");
  await assert.rejects(queue.finish(job.id, semanticJob.lease, recognition, files), { status: 409 });
  await queue.finish(job.id, semanticJob.lease, {
    ...recognition, name: "Navy Camisole",
    attributes: { season: { value: "Transitional", kind: "inferred", similarity: .27 } },
    prediction: { ...recognition.prediction, category: "Tops", subcategory: "Camisole" },
    models: { ...recognition.models, recognition: "millicent-3c.1" },
  });
  const reanalysed = await repo.get(job.id);
  assert.equal(reanalysed.previousAnalysis.prediction.category, "Bottoms");
  assert.equal(reanalysed.analysis.prediction.category, "Tops");
  assert.equal(reanalysed.analysis.models.recognition, "millicent-3c.1");
  assert.equal(reanalysed.intelligence.styling.seasons.value[0], "Transitional");
  assert.equal(reanalysed.intelligence.category.source, "user");
  assert.equal(reanalysed.intelligence.appearance.primaryColour.value, "Indigo");
  assert.equal(reanalysed.name, "My silk top");
  assert.equal(reanalysed.metadata.colour, "Indigo");
  const pixelsAfter = await db.garment.findUniqueOrThrow({ where: { id: job.id } });
  for (const key of ["originalKey", "processedKey", "maskKey", "thumbnailKey"]) assert.equal(pixelsAfter[key], pixelsBefore[key]);
  assert.deepEqual(await fitting.asset(job.id, ready.revision), overlay);
  await queue.enqueue(job.id, false);
  const refreshed = await queue.claim();
  await queue.finish(job.id, refreshed.lease, recognition, files);
  await assert.rejects(fitting.asset(job.id, ready.revision), { status: 404 });
  assert.equal((await fitting.status(job.id)).status, "idle");
  assert.equal((await db.garmentFitting.findUniqueOrThrow({ where: { garmentId: job.id } })).stale, true);
  assert.deepEqual(await derived.read(activeFit.assetKey), overlay);
  await repo.update(job.id, { subcategory: "Tank Top" });
  const tank = await db.garment.findUniqueOrThrow({ where: { id: job.id } });
  await db.garmentFitting.update({ where: { garmentId: job.id }, data: {
    profile: "tank", algorithmVersion: "section-mesh-v2", sourceKey: tank.processedKey, maskKey: tank.maskKey,
    stale: false, correction: landmarks,
  } });
  assert.equal((await fitting.status(job.id)).status, "idle");
  assert.equal((await fitting.request(job.id)).status, "queued");
  const tankFit = await fitting.claim();
  assert.equal(tankFit.profile, "tank");
  assert.deepEqual(tankFit.correction, landmarks);
  await fitting.finish(job.id, tankFit.lease, { ...result, profile: "tank", algorithmVersion: algorithm.versions.tank }, photo(overlay));
  assert.equal((await fitting.status(job.id)).status, "ready");

  const oldRevision = (await fitting.status(job.id)).revision;
  await repo.update(job.id, { garmentLength: "Regular" });
  assert.equal((await fitting.status(job.id)).status, "idle");
  await assert.rejects(fitting.asset(job.id, oldRevision), { status: 404 });
  await fitting.request(job.id);
  const lengthEdit = await fitting.claim();
  assert.deepEqual(lengthEdit.correction, landmarks);
  assert.equal(lengthEdit.hints.garmentLength, "Regular");
  assert.equal(lengthEdit.hints.manualLength, true);
  await fitting.finish(job.id, lengthEdit.lease, { ...result, profile: "tank", algorithmVersion: algorithm.versions.tank }, photo(overlay));

  await repo.update(job.id, { subcategory: "Corset" });
  assert.equal((await fitting.request(job.id)).profile, "strapless");
  const corset = await fitting.claim();
  const strapped = { ...result, profile: "strapless", algorithmVersion: algorithm.versions.strapless,
    resolvedProfile: "tank", landmarkMethod: "silhouette" };
  await assert.rejects(fitting.finish(job.id, corset.lease, { ...strapped, resolvedProfile: "tee" }, photo(overlay)), { status: 422 });
  await fitting.finish(job.id, corset.lease, strapped, photo(overlay));
  assert.equal((await fitting.status(job.id)).result.resolvedProfile, "tank");

  await repo.update(job.id, { subcategory: "Sweater", sleeveLength: "Long Sleeves" });
  assert.equal((await fitting.request(job.id)).status, "queued");
  const sleevedFit = await fitting.claim();
  assert.equal(sleevedFit.profile, "tee");
  const sleeveLandmarks = Object.fromEntries(fittingRows.tee.map((name, i) => [name, [[.2, .1 + i * .1], [.8, .1 + i * .1]]]));
  await fitting.finish(job.id, sleevedFit.lease, {
    ...result, profile: "tee", algorithmVersion: algorithm.versions.tee,
    sourceLandmarks: sleeveLandmarks, targetLandmarks: sleeveLandmarks, sleeveRegions: 2,
  }, photo(overlay));
  const sharedSleeve = await fitting.request(job.id);
  assert.equal(sharedSleeve.status, "ready");
  assert.equal(sharedSleeve.result.sleeveRegions, 2);
  assert.deepEqual(await fitting.asset(job.id, sharedSleeve.revision), overlay);

  const corrected = await repo.update(job.id, { sleeveType: "Bell Sleeve" });
  assert.equal(corrected.metadata.sleeveType, "Bell Sleeve");
  assert.equal((await fitting.status(job.id)).status, "idle");
  await fitting.request(job.id);
  const bell = await fitting.claim();
  assert.equal(bell.hints.sleeveType, "Bell Sleeve");
  await fitting.finish(job.id, bell.lease, sharedSleeve.result, photo(overlay));
  await repo.update(job.id, { waistRise: "High" });
  assert.equal((await fitting.status(job.id)).status, "idle");
  await repo.update(job.id, { subcategory: null, sleeveLength: null, sleeveType: null, waistRise: null });
  assert.equal((await fitting.request(job.id)).profile, "auto");
  const untypedFit = await fitting.claim();
  const inferredFit = { ...result, profile: "auto", resolvedProfile: "tee", algorithmVersion: algorithm.versions.auto,
    sourceLandmarks: sleeveLandmarks, targetLandmarks: sleeveLandmarks, sleeveRegions: 2 };
  await assert.rejects(fitting.finish(job.id, untypedFit.lease, { ...inferredFit, resolvedProfile: "dress" }, photo(overlay)), { status: 422 });
  await fitting.finish(job.id, untypedFit.lease, inferredFit, photo(overlay));
  assert.equal((await fitting.status(job.id)).result.resolvedProfile, "tee");

  await db.garment.update({ where: { id: job.id }, data: { modelInfo: { segmentation: "new mask policy" } } });
  assert.equal((await fitting.status(job.id)).status, "idle");
  await fitting.request(job.id);
  const panels = await fitting.claim();
  const bodice = { ...landmarks, underbust: landmarks.bust };
  const panelResult = { ...result, profile: "auto", algorithmVersion: algorithm.versions.auto,
    panelKind: "structured corset", sourceLandmarks: bodice, targetLandmarks: bodice };
  await assert.rejects(fitting.finish(job.id, panels.lease, { ...panelResult, sourceLandmarks: landmarks }, photo(overlay)));
  await fitting.finish(job.id, panels.lease, panelResult, photo(overlay));
  assert.equal((await fitting.status(job.id)).result.panelKind, "structured corset");

  const missing = await db.garmentFitting.findUniqueOrThrow({ where: { garmentId: job.id } });
  await derived.remove(missing.assetKey);
  assert.equal((await fitting.status(job.id)).failureKind, "asset");
  await assert.rejects(fitting.asset(job.id, missing.revision), { status: 404 });
  assert.equal((await fitting.request(job.id, true)).status, "queued");
  const restored = await fitting.claim();
  await fitting.finish(job.id, restored.lease, inferredFit, photo(overlay));
  const readyAgain = await fitting.status(job.id);
  assert.notEqual(readyAgain.revision, missing.revision);
  assert.equal((await fitting.request(job.id, true, undefined, missing.revision)).revision, readyAgain.revision);
  assert.equal((await fitting.request(job.id, true, undefined, readyAgain.revision)).status, "queued");
  const retryAfterDecodeError = await fitting.claim();
  await fitting.finish(job.id, retryAfterDecodeError.lease, inferredFit, photo(overlay));
  await queue.enqueue(job.id, false, true);
  const wornTop = await queue.claim();
  await queue.finish(job.id, wornTop.lease, {
    ...recognition, name: "Tank Top",
    prediction: { ...recognition.prediction, category: "Tops", subcategory: "Tank Top", containsWearer: true },
  });
  assert.equal((await repo.get(job.id)).analysis.prediction.containsWearer, true);
  assert.equal((await fitting.status(job.id)).status, "unavailable");
  await repo.delete(job.id);
  await repo.list();
  assert.deepEqual(await readdir(wardrobePaths().derived), []);
} finally {
  await db.$disconnect();
}
