import { PrismaLibSql } from "@prisma/adapter-libsql";
import { PrismaClient } from "../../generated/prisma/client.ts";
import { wardrobePaths } from "./paths.ts";

const globalDatabase = globalThis as typeof globalThis & { millicentDatabase?: PrismaClient };

export function database() {
  return globalDatabase.millicentDatabase ??= new PrismaClient({
    adapter: new PrismaLibSql({ url: wardrobePaths().databaseUrl }),
  });
}
