# Millicent’s Closet

The vintage frontend uses Next.js App Router, React, TypeScript, and Tailwind CSS. Studio opens at the root URL. Home, Wardrobe, Lookbook, and Profile are available in the shared header.

## Run locally

Use Node.js 24.11 or later in the Node 24 release line. Run these commands from the repository root.

```sh
npm ci
npm run db:generate
npm run db:migrate
npm run dev -- --hostname 127.0.0.1
```

Open [localhost:3000](http://localhost:3000). Prisma Client is generated locally. Apply committed migrations with `npm run db:migrate`. After editing `prisma/schema.prisma` during development, run `npx prisma migrate dev --name describe_change` and `npm run db:generate`.

## Local database and photos

Prisma 7 manages the SQLite schema and queries. The libSQL adapter opens the SQLite file locally. Sharp verifies image content, dimensions, and pixel decoding before the app saves a photo.

- `MILLICENT_DATA_DIR` selects the data directory. Set it in the process environment or project-root `.env` before running migrations and starting Next.js. Relative paths resolve from the repository root.
- The default directory is `.millicent-data/`, excluded from Git. It contains `wardrobe.sqlite` and `originals/`. Keep a custom directory outside the checkout or under the ignored default directory.
- Photos are stored byte-for-byte under generated filenames. The database stores references and metadata. Image URLs use garment IDs and serve only the matching saved original.
- Deleting a garment queues removal of its original in SQLite. The app attempts cleanup immediately and retries pending cleanup when it lists the wardrobe.

## Current functionality

Wardrobe accepts up to 20 JPEG, PNG, or WebP images per batch, with a 10 MB, 8,192-pixel-per-side, and 24-megapixel limit per image. Each photo has a user-chosen name and category. Optional metadata can be edited and is searchable. Bulk uploads report results for each image.

Wardrobe and Studio use the same SQLite collection. Studio’s **Use Sample Garments** control opens a separate sample collection. Lookbook keeps outfit IDs, timestamps, and garment IDs in browser localStorage, and resolves the pieces against their current categories when displaying or restoring a look. Missing or reclassified pieces are skipped.

This is a single-user local app. Uploaded garments start in the `pending` processing state and show their original photos in the wardrobe. Processed images, thumbnails, masks, landmarks, fitting, and AI styling are reserved for future work. Earlier prototype IndexedDB records belong to that prototype and do not migrate into SQLite.

## Verify

```sh
npm test
npm run lint
npx tsc --noEmit
npm run build
npm start -- --hostname 127.0.0.1
```

The automated wardrobe tests create their own temporary SQLite database and image files.

## Previous prototype notes

These notes describe the preserved Y2K prototype source.

A Y2K-inspired personal wardrobe and outfit styling prototype built with Next.js, React, TypeScript, and Tailwind CSS.

### Run locally

```bash
npm install
npm run dev
```

### Product foundation

- Upload JPG, PNG, and WEBP wardrobe photos. Review the original photos and assign categories before saving.
- Wardrobe images and item metadata persist in browser IndexedDB. Saved looks and preferences use browser localStorage.
- Outfit suggestions come from a deterministic rules-and-scoring engine in `lib/recommendations.ts` and use only the current wardrobe.
- Studio collages arrange the original wardrobe images; no generated garment images or person fitting are used.
- Millicent.exe supports local intent parsing for outfit requests and single-piece replacement.

### Prototype limits

- Data belongs to this browser profile and device; there is no account sync, server database, or cloud image storage.
- Background removal is not configured. Original photos stay intact and are used in the closet and collages.
- No clothing-recognition model or LLM provider is configured. Categories and uncertain metadata require user review; the stylist uses a deterministic parser.

### Checks

```bash
npm test
npm run lint
npm run build
```
