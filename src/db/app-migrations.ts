import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { migrate } from "drizzle-orm/libsql/migrator";
import { sql } from "drizzle-orm";
import { appDb } from "./app";
import { getAppDbFileUrl, resolveSqliteFilePath } from "@/lib/db-paths";

const MIGRATIONS_FOLDER = resolve(process.cwd(), "drizzle-app");
const MIGRATIONS_TABLE = "__drizzle_migrations";
const BASELINE_APP_TABLES = [
  "users",
  "lists",
  "list_directors",
  "tmdb_cache",
  "imdb_import_jobs",
  "imdb_import_logs",
] as const;

async function ensureAppDbDirectory() {
  const appDbPath = resolveSqliteFilePath(getAppDbFileUrl());
  await mkdir(dirname(appDbPath), { recursive: true });
}

async function getExistingAppTables() {
  const rows = await appDb.all<{ name: string }>(
    sql`select name from sqlite_master where type = 'table' and name in (${sql.join(
      BASELINE_APP_TABLES.map((tableName) => sql`${tableName}`),
      sql`, `,
    )})`,
  );

  return new Set(rows.map((row) => row.name));
}

async function hasMigrationTable() {
  const rows = await appDb.all<{ name: string }>(
    sql`select name from sqlite_master where type = 'table' and name = ${MIGRATIONS_TABLE} limit 1`,
  );

  return rows.length > 0;
}

async function baselineExistingSchema() {
  const migrations = readMigrationFiles({
    migrationsFolder: MIGRATIONS_FOLDER,
    migrationsTable: MIGRATIONS_TABLE,
  });

  await appDb.run(sql`
    CREATE TABLE IF NOT EXISTS ${sql.identifier(MIGRATIONS_TABLE)} (
      id integer primary key autoincrement,
      hash text not null,
      created_at numeric
    )
  `);

  const appliedMigrations = await appDb.all<{ hash: string; created_at: number }>(
    sql`select hash, created_at from ${sql.identifier(MIGRATIONS_TABLE)} order by created_at asc`,
  );

  if (appliedMigrations.length > 0) {
    return;
  }

  const baselineMigration = migrations[0];
  if (!baselineMigration) {
    throw new Error("No baseline app database migration was found.");
  }

  await appDb.run(sql`
    insert into ${sql.identifier(MIGRATIONS_TABLE)} ("hash", "created_at")
    values (${baselineMigration.hash}, ${baselineMigration.folderMillis})
  `);
}

async function prepareExistingSchemaForMigrations() {
  if (await hasMigrationTable()) {
    return;
  }

  const existingTables = await getExistingAppTables();

  if (existingTables.size === 0) {
    return;
  }

  if (existingTables.size !== BASELINE_APP_TABLES.length) {
    throw new Error(
      `Existing app database is only partially initialized (${existingTables.size}/${BASELINE_APP_TABLES.length} tables) and cannot be auto-baselined safely.`,
    );
  }

  await baselineExistingSchema();
}

async function runAppDbMigrations() {
  await ensureAppDbDirectory();
  await prepareExistingSchemaForMigrations();
  await migrate(appDb, {
    migrationsFolder: MIGRATIONS_FOLDER,
    migrationsTable: MIGRATIONS_TABLE,
  });
}

export function ensureAppDbMigrated() {
  const globalState = globalThis as typeof globalThis & {
    __appDbMigrationPromise?: Promise<void>;
  };

  if (!globalState.__appDbMigrationPromise) {
    globalState.__appDbMigrationPromise = runAppDbMigrations();
  }

  return globalState.__appDbMigrationPromise;
}
