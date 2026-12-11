# Millicent’s Closet

The vintage frontend uses Next.js App Router, React, TypeScript, and Tailwind CSS. Studio opens at the root URL. Home, Wardrobe, Lookbook, and Profile are available in the shared header.

## Run the current frontend

Use the installed dependencies, or run `npm install` in a fresh checkout. Start with `npm run dev` and open [localhost:3000](http://localhost:3000).

Verify with `npm test`, `npm run lint`, `npx tsc --noEmit`, and `npm run build`. After a production build, `npm start` serves the app locally.

## Studio and Lookbook

Studio uses supplied garment cutouts and a legacy jeans thumbnail as development fixtures. The wardrobe identifies this sample collection separately from personal garments. Avatar layers share the base doll’s 210 × 748 coordinate space. The stage uses a CSS podium and contact shadow and displays hair baked into the supplied doll. Fixture images have no fitting data for this doll, so selections remain visible in the garment grid and outfit summary.

Lookbook stores outfit IDs, timestamps, and garment IDs in browser localStorage. Garment upload processing and AI styling are planned for later work.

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

