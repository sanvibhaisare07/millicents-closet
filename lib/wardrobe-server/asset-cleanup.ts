import type { PrismaClient } from "../../generated/prisma/client.ts";
import type { OriginalPhotoStorage } from "./photo-storage.ts";

export interface WardrobePhotoStores {
  originals: OriginalPhotoStorage;
  derived: OriginalPhotoStorage;
}

export async function clearPhoto(db: PrismaClient, store: OriginalPhotoStorage, key: string) {
  try {
    await store.remove(key);
    await db.pendingPhotoDeletion.deleteMany({ where: { key } });
  } catch (error) {
    console.error("Could not finish wardrobe photo cleanup.", error);
  }
}

export async function clearDuePhotos(db: PrismaClient, photos: WardrobePhotoStores) {
  const pending = await db.pendingPhotoDeletion.findMany({
    where: { OR: [{ availableAfter: null }, { availableAfter: { lte: new Date() } }] },
    take: 100,
  });
  for (const { key, kind } of pending) {
    await clearPhoto(db, kind === "derived" ? photos.derived : photos.originals, key);
  }
}
