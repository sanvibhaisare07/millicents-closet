import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import sharp from "sharp";
import { availableLayers, filterGarments } from "../lib/studio/outfits.ts";
import { database } from "../lib/wardrobe-server/database.ts";
import { wardrobePaths } from "../lib/wardrobe-server/paths.ts";
import { localPhotoStorage } from "../lib/wardrobe-server/photo-storage.ts";
import { wardrobeRepository } from "../lib/wardrobe-server/repository.ts";

const sample = { name: "Ivory shirt", category: "Tops" };
const image = () => sharp({ create: { width: 24, height: 24, channels: 4, background: "#ffff0080" } });
const photo = (bytes) => new File([bytes], "shirt.png", { type: "image/png" });
const db = database();

try {
  const storage = localPhotoStorage(wardrobePaths().originals);
  const repo = wardrobeRepository(db, storage);
  const bytes = await image().png().toBuffer();
  const garment = await repo.create(photo(bytes), { ...sample, fabric: "cotton", occasionTags: ["Work"] });
  assert.equal(garment.processingStatus, "pending");
  assert.equal(garment.metadata.processedImage, undefined);
  assert.equal(garment.metadata.thumbnail, undefined);
  assert.equal(garment.metadata.originalImage, "/api/garments/" + garment.id + "/image");
  assert.equal(await sharp((await repo.original(garment.id)).bytes).metadata().then(info => info.hasAlpha), true);
  assert.deepEqual((await repo.original(garment.id)).bytes, bytes);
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

  const failing = wardrobeRepository(db, { ...storage, remove: async () => { throw Error("File temporarily locked"); } });
  await failing.delete(garment.id);
  await assert.rejects(repo.original(garment.id), { status: 404 });
  assert.equal(await db.pendingPhotoDeletion.count(), 1);
  assert.deepEqual(await repo.list(), []);
  assert.deepEqual(await readdir(wardrobePaths().originals), []);
  assert.equal(await db.pendingPhotoDeletion.count(), 0);
  await assert.rejects(storage.write("../invalid.png", bytes), /Invalid photo storage key/);
} finally {
  await db.$disconnect();
}
