import { existsSync, mkdirSync } from "node:fs";
import { defineConfig } from "prisma/config";
import { wardrobePaths } from "./lib/wardrobe-server/paths.ts";

if (existsSync(".env")) process.loadEnvFile(".env");
const paths = wardrobePaths();
mkdirSync(paths.root, { recursive: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: paths.databaseUrl },
});
