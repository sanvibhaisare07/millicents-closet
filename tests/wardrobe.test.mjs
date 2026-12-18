import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import sharp from "sharp";
import { maxImageBytes, parseGarmentInput, WardrobeError } from "../lib/studio/wardrobe-contract.ts";
import { validateImage } from "../lib/wardrobe-server/images.ts";
import { verifyMutationOrigin } from "../lib/wardrobe-server/http.ts";

const sample = { name: "Ivory shirt", category: "Tops" };
const image = () => sharp({ create: { width: 24, height: 24, channels: 4, background: "#ffff0080" } });
const photo = (bytes, name = "shirt.png", type = "image/png") => new File([bytes], name, { type });

test("mutations use the browser Host when the framework rewrites its absolute URL", () => {
  const url = "http://localhost:3134/api/garments";
  const host = "127.0.0.1:3134";
  assert.doesNotThrow(() => verifyMutationOrigin(new Request(url, { headers: { host, origin: "http://" + host } })));
  assert.throws(() => verifyMutationOrigin(new Request(url, { headers: { host, origin: "http://another-site.test" } })),
    { status: 403 });
});

test("metadata validates categories, cleans tags, clears optional values, and rejects internal fields", () => {
  const initial = parseGarmentInput({ ...sample, fabric: " cotton ", styleTags: [" casual ", "casual"] });
  assert.deepEqual(initial, { ...sample, fabric: "cotton", styleTags: ["casual"] });
  assert.deepEqual(parseGarmentInput({ fabric: null, styleTags: [] }, initial), sample);
  assert.throws(() => parseGarmentInput({ ...sample, category: "Shoes" }), WardrobeError);
  assert.throws(() => parseGarmentInput({ ...sample, processingStatus: "completed" }), WardrobeError);
  assert.throws(() => parseGarmentInput({ ...sample, name: "" }), WardrobeError);
});

test("decoded formats and bytes are verified independently of filename and MIME", async () => {
  for (const format of ["jpeg", "png", "webp"]) {
    const bytes = await image().toFormat(format).toBuffer();
    const result = await validateImage(photo(bytes, "fake.jpg", "text/plain"));
    assert.equal(result.format, format);
    assert.equal(result.width, 24);
    assert.deepEqual(result.bytes, bytes);
  }
  const bytes = await image().png().toBuffer();
  const corrupted = Buffer.from(bytes);
  corrupted[Math.floor(corrupted.length / 2)] ^= 255;
  await assert.rejects(validateImage(photo(corrupted)), WardrobeError);
  await assert.rejects(validateImage(photo(bytes.subarray(0, -12))), WardrobeError);
  await assert.rejects(validateImage(photo(Buffer.from("Not a photo"))), { status: 415 });
  await assert.rejects(validateImage(photo(Buffer.alloc(0))), { status: 400 });
  await assert.rejects(validateImage(photo(Buffer.alloc(maxImageBytes + 1))), { status: 413 });
  const wide = await sharp({ create: { width: 8193, height: 1, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(validateImage(photo(wide)), { status: 413 });
});

test("SQLite persists wardrobe data and handles cleanup after create or delete failures", async () => {
  const root = await mkdtemp(join(tmpdir(), "millicent-test-"));
  try {
    const bootstrap = new DatabaseSync(join(root, "wardrobe.sqlite"));
    const migrations = (await readdir("prisma/migrations", { withFileTypes: true }))
      .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
    for (const directory of migrations) {
      bootstrap.exec(await readFile(join("prisma/migrations", directory, "migration.sql"), "utf8"));
    }
    bootstrap.close();

    // The child owns SQLite's native handles, so Windows can delete the database after it exits.
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "tests/wardrobe-scenario.mjs"], {
      env: { ...process.env, MILLICENT_DATA_DIR: root },
      encoding: "utf8",
      timeout: 20_000,
    });
    assert.equal(run.status, 0, run.stderr || run.error?.message);
  } finally {
    if (dirname(resolve(root)) === resolve(tmpdir())) {
      await rm(root, { recursive: true, force: true, maxRetries: 5 });
    }
  }
});
