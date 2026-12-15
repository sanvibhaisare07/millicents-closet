import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function wardrobePaths() {
  const root = resolve(process.env.MILLICENT_DATA_DIR || ".millicent-data");
  const pathname = pathToFileURL(join(root, "wardrobe.sqlite")).pathname;
  return {
    root,
    databaseUrl: "file:" + (process.platform === "win32" ? pathname.slice(1) : pathname),
    originals: join(root, "originals"),
  };
}
