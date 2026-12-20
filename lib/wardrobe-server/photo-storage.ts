import { mkdir, open, readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";

export const isGarmentId = (id: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);

export interface OriginalPhotoStorage {
  write(key: string, bytes: Uint8Array): Promise<void>;
  read(key: string): Promise<Uint8Array>;
  exists(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;
}

export function localPhotoStorage(directory: string): OriginalPhotoStorage {
  function filename(key: string) {
    const [id, extension, extra] = key.split(".");
    if (!isGarmentId(id) || extra !== undefined || !["jpeg", "png", "webp"].includes(extension)) {
      throw new Error("Invalid photo storage key.");
    }
    return join(directory, key);
  }

  return {
    async write(key, bytes) {
      const path = filename(key);
      await mkdir(directory, { recursive: true });
      const file = await open(path, "wx");
      try {
        try {
          await file.writeFile(bytes);
        } finally {
          await file.close();
        }
      } catch (error) {
        await rm(path, { force: true });
        throw error;
      }
    },
    read: (key) => readFile(filename(key)),
    async exists(key) {
      try {
        const file = await stat(filename(key));
        return file.isFile() && file.size > 0;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
        throw error;
      }
    },
    remove: (key) => rm(filename(key), { force: true }),
  };
}
