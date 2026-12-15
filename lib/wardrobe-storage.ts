import type { WardrobeItem } from "./wardrobe";

const DATABASE = "millicent-closet-wardrobe";
const STORE = "uploaded-garments";
type StoredGarment = { item: Omit<WardrobeItem, "listingAsset">; image: Blob };

function metadataOnly(item: WardrobeItem): StoredGarment["item"] {
  const metadata = { ...item } as Partial<WardrobeItem>;
  delete metadata.listingAsset;
  return metadata as StoredGarment["item"];
}

function openWardrobeDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "item.id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open the wardrobe database."));
  });
}

export async function saveUploadedGarment(item: WardrobeItem, image: Blob): Promise<void> {
  const database = await openWardrobeDatabase();
  const metadata = metadataOnly(item);
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put({ item: metadata, image } satisfies StoredGarment);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not save this clothing photo."));
    transaction.onabort = () => reject(transaction.error ?? new Error("Saving this clothing photo was cancelled."));
  });
  database.close();
}

export async function loadUploadedGarments(): Promise<WardrobeItem[]> {
  const database = await openWardrobeDatabase();
  const entries = await new Promise<StoredGarment[]>((resolve, reject) => {
    const request = database.transaction(STORE, "readonly").objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as StoredGarment[]);
    request.onerror = () => reject(request.error ?? new Error("Could not load the wardrobe."));
  });
  database.close();
  return entries.map(({ item, image }) => {
    const imageUrl = URL.createObjectURL(image);
    return { ...item, listingAsset: imageUrl };
  });
}

export async function updateUploadedGarment(item: WardrobeItem): Promise<void> {
  const database = await openWardrobeDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    const store = transaction.objectStore(STORE);
    const request = store.get(item.id);
    request.onsuccess = () => {
      const existing = request.result as StoredGarment | undefined;
      if (!existing) return;
      const metadata = metadataOnly(item);
      store.put({ item: metadata, image: existing.image } satisfies StoredGarment);
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not update wardrobe details."));
  });
  database.close();
}

export async function deleteUploadedGarment(id: string): Promise<void> {
  const database = await openWardrobeDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Could not remove this clothing photo."));
  });
  database.close();
}
