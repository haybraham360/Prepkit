import path from "node:path";
import fs from "node:fs";
import { drizzle as drizzlePglite, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { env } from "@/lib/env";
import * as schema from "./schema";

export type DB = PgliteDatabase<typeof schema>;

type Holder = { db?: Promise<DB> };
const g = globalThis as unknown as { __prepkitDb?: Holder };
g.__prepkitDb ??= {};

const migrationsFolder = path.join(process.cwd(), "drizzle");

async function init(): Promise<DB> {
  if (env.DATABASE_URL) {
    // Hosted Postgres (Supabase, Neon, local Postgres…)
    const { default: postgres } = await import("postgres");
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const client = postgres(env.DATABASE_URL, { max: 10, prepare: false });
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder });
    // Both drivers expose the same query builder surface.
    return db as unknown as DB;
  }

  // Embedded Postgres (PGlite) stored on disk — zero-setup local development.
  const { PGlite } = await import("@electric-sql/pglite");
  const dir = path.resolve(process.cwd(), env.DATA_DIR, "pg");
  fs.mkdirSync(dir, { recursive: true });
  const client = await PGlite.create(dir);
  const db = drizzlePglite(client, { schema });
  await migratePglite(db, { migrationsFolder });
  return db;
}

export function getDb(): Promise<DB> {
  g.__prepkitDb!.db ??= init().catch((err) => {
    g.__prepkitDb!.db = undefined;
    throw err;
  });
  return g.__prepkitDb!.db;
}

export { schema };
