import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function wardrobePaths() {
  const root = resolve(process.env.MILLICENT_DATA_DIR || ".millicent-data");
  const database = join(root, "wardrobe.sqlite");
  const pathname = pathToFileURL(database).pathname;
  return {
    root,
    database,
    databaseUrl: "file:" + (process.platform === "win32" ? pathname.slice(1) : pathname),
    migrationUrl: "file:" + (process.platform === "win32" ? database.replaceAll("\\", "/") : database),
    originals: join(root, "originals"),
    derived: join(root, "derived"),
  };
}
