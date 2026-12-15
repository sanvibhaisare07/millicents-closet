import { closeSync, existsSync, mkdirSync, openSync } from "node:fs";
import { defineConfig } from "prisma/config";
import { wardrobePaths } from "./lib/wardrobe-server/paths.ts";

if (existsSync(".env")) process.loadEnvFile(".env");
const paths = wardrobePaths();
mkdirSync(paths.root, { recursive: true });
// Initialize a file if needed. The Windows migration engine expects it to exist.
closeSync(openSync(paths.database, "a"));

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: paths.migrationUrl },
});
