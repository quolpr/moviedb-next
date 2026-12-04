import { createClient, type InStatement } from "@libsql/client";
import { eq } from "drizzle-orm";
import { createGunzip } from "node:zlib";
import { createInterface } from "node:readline";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { createReadStream, createWriteStream } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { appDb } from "@/db/app";
import { imdbImportJobs, imdbImportLogs } from "@/db/app-schema";
import {
  getImdbDbFileUrl,
  getImdbDownloadsDir,
  getImdbTempDir,
  resolveSqliteFilePath,
} from "@/lib/db-paths";
import {
  IMDB_DATASETS,
  type ImportPhase,
  type ImportStatus,
  type SerializedImportJob,
  type SerializedImportLog,
} from "@/lib/imdb-import-shared";
import { requestExternalStream } from "@/lib/external-http";
import { getActiveProxyUrl } from "@/lib/proxy-settings";

const IMDB_DATASET_BASE_URL = "https://datasets.imdbws.com";
const INSERT_BATCH_SIZE = 5_000;
const PROGRESS_UPDATE_EVERY_ROWS = 5_000;
const DOWNLOAD_TIMEOUT_MS = 30_000;

type ImportJobRow = typeof imdbImportJobs.$inferSelect;
type ImportLogRow = typeof imdbImportLogs.$inferSelect;

type ImportJobPatch = Partial<{
  status: ImportStatus;
  phase: ImportPhase;
  message: string;
  currentFile: string | null;
  currentTable: string | null;
  fileIndex: number;
  totalFiles: number;
  rowsProcessed: number;
  totalRows: number;
  downloadedBytes: number;
  totalDownloadBytes: number;
  error: string | null;
  finishedAt: Date | null;
}>;

const runningJobs =
  (globalThis as typeof globalThis & {
    __imdbImportJobs?: Map<string, Promise<void>>;
  }).__imdbImportJobs ?? new Map<string, Promise<void>>();

if (!(globalThis as typeof globalThis & { __imdbImportJobs?: Map<string, Promise<void>> }).__imdbImportJobs) {
  (globalThis as typeof globalThis & { __imdbImportJobs?: Map<string, Promise<void>> }).__imdbImportJobs =
    runningJobs;
}

function serializeJob(job: ImportJobRow): SerializedImportJob {
  return {
    id: job.id,
    status: job.status as ImportStatus,
    phase: job.phase as ImportPhase,
    message: job.message,
    currentFile: job.currentFile,
    currentTable: job.currentTable,
    fileIndex: job.fileIndex,
    totalFiles: job.totalFiles,
    rowsProcessed: job.rowsProcessed,
    totalRows: job.totalRows,
    downloadedBytes: job.downloadedBytes,
    totalDownloadBytes: job.totalDownloadBytes,
    error: job.error,
    startedByUserId: job.startedByUserId,
    startedAt: job.startedAt.toISOString(),
    finishedAt: job.finishedAt?.toISOString() ?? null,
    updatedAt: job.updatedAt.toISOString(),
  };
}

function serializeLog(log: ImportLogRow): SerializedImportLog {
  return {
    id: log.id,
    jobId: log.jobId,
    phase: log.phase as ImportPhase,
    message: log.message,
    createdAt: log.createdAt.toISOString(),
  };
}

function getImdbCacheDir() {
  return getImdbDownloadsDir();
}

function createImdbClient(url: string) {
  return createClient({ url });
}

function formatMegabytes(bytes: number) {
  return `${(bytes / 1_048_576).toFixed(1)} MB`;
}

async function updateImportJob(id: string, patch: ImportJobPatch) {
  await appDb
    .update(imdbImportJobs)
    .set({
      ...patch,
      updatedAt: new Date(),
    })
    .where(eq(imdbImportJobs.id, id));
}

async function appendImportLog(
  jobId: string,
  phase: ImportPhase,
  message: string,
  { print = true }: { print?: boolean } = {},
) {
  if (print) {
    console.log(`[imdb-import][${jobId}][${phase}] ${message}`);
  }

  await appDb.insert(imdbImportLogs).values({
    jobId,
    phase,
    message,
  });
}

async function getLatestImportJobRow() {
  return appDb.query.imdbImportJobs.findFirst({
    orderBy: (table, { desc }) => [desc(table.startedAt)],
  });
}

export async function getLatestImportJob() {
  const job = await getLatestImportJobRow();
  return job ? serializeJob(job) : null;
}

export async function getImportLogs(jobId: string, limit = 120) {
  const rows = await appDb.query.imdbImportLogs.findMany({
    where: eq(imdbImportLogs.jobId, jobId),
    orderBy: (table, { desc }) => [desc(table.id)],
    limit,
  });

  return rows.reverse().map(serializeLog);
}

export async function getLatestImportSnapshot() {
  const job = await reconcileImportJobState();
  const logs = job ? await getImportLogs(job.id) : [];
  return { job, logs };
}

export async function reconcileImportJobState() {
  const latest = await getLatestImportJobRow();

  if (
    !latest ||
    (latest.status !== "queued" && latest.status !== "running")
  ) {
    return latest ? serializeJob(latest) : null;
  }

  if (runningJobs.has(latest.id)) {
    return serializeJob(latest);
  }

  const wasQueued = latest.status === "queued";
  const message = wasQueued
    ? "Importer stopped before startup because the server process restarted."
    : "Importer stopped because the server process restarted.";
  const error = wasQueued
    ? "Server process restarted before the queued import started."
    : "Server process restarted while the import was in progress.";
  const logMessage = wasQueued
    ? "Importer state reconciled to failed after a restart interrupted the queued job."
    : "Importer state reconciled to failed after a server restart.";

  await updateImportJob(latest.id, {
    status: "failed",
    phase: "failed",
    message,
    error,
    finishedAt: new Date(),
  });
  await appendImportLog(latest.id, "failed", logMessage);

  const refreshed = await getLatestImportJobRow();
  return refreshed ? serializeJob(refreshed) : null;
}

export async function startImdbImport(startedByUserId: string) {
  const latest = await reconcileImportJobState();

  if (latest?.status === "running" && runningJobs.has(latest.id)) {
    return latest;
  }

  const id = crypto.randomUUID();
  const now = new Date();

  await appDb.insert(imdbImportJobs).values({
    id,
    status: "queued",
    phase: "queued",
    message: "Queued for import startup.",
    currentFile: null,
    currentTable: null,
    fileIndex: 0,
    totalFiles: IMDB_DATASETS.length,
    rowsProcessed: 0,
    totalRows: 0,
    error: null,
    startedByUserId,
    startedAt: now,
    finishedAt: null,
    updatedAt: now,
  });
  await appendImportLog(id, "queued", "Import request accepted and queued.");

  const proxyUrl = await getActiveProxyUrl();
  const task = runImdbImport(id, proxyUrl)
    .catch((err) => {
      console.error(`[imdb-import][${id}] Unhandled error:`, err);
      // Job failure is already persisted inside runImdbImport.
    })
    .finally(() => {
      runningJobs.delete(id);
    });

  runningJobs.set(id, task);

  const created = await getLatestImportJobRow();
  return created ? serializeJob(created) : null;
}

async function ensureDownloaded(
  filename: string,
  cacheDir: string,
  jobId: string,
  proxyUrl: string | null,
) {
  await mkdir(cacheDir, { recursive: true });
  const destination = resolve(cacheDir, filename);
  const temporaryDestination = `${destination}.part`;

  try {
    await stat(destination);
    await updateImportJob(jobId, {
      phase: "downloading",
      status: "running",
      message: `Using cached dataset ${filename}.`,
      currentFile: filename,
    });
    await appendImportLog(jobId, "downloading", `Using cached file ${filename}.`);
    return destination;
  } catch {
    // Continue to download.
  }

  const url = `${IMDB_DATASET_BASE_URL}/${filename}`;
  const response = await requestExternalStream(url, {
    proxyUrl,
    timeoutMs: DOWNLOAD_TIMEOUT_MS,
  });
  const status = response.statusCode ?? 0;

  if (status < 200 || status >= 300) {
    response.resume();
    throw new Error(`Failed to download ${filename}: HTTP ${status}`);
  }

  const totalBytes = Number(response.headers["content-length"] ?? "0");

  await updateImportJob(jobId, {
    phase: "downloading",
    status: "running",
    message: `Downloading ${filename} from IMDb.`,
    currentFile: filename,
    downloadedBytes: 0,
    totalDownloadBytes: totalBytes,
  });
  await appendImportLog(
    jobId,
    "downloading",
    totalBytes > 0
      ? `Downloading ${filename} (${formatMegabytes(totalBytes)} total).`
      : `Downloading ${filename}.`,
  );

  await rm(temporaryDestination, { force: true });
  const writer = createWriteStream(temporaryDestination);
  let downloadedBytes = 0;
  let lastLogAt = Date.now();

  try {
    for await (const chunk of response) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      downloadedBytes += buffer.byteLength;
      if (!writer.write(buffer)) {
        await new Promise<void>((resolvePromise, rejectPromise) => {
          writer.once("drain", resolvePromise);
          writer.once("error", rejectPromise);
        });
      }

      const now = Date.now();
      if (now - lastLogAt >= 1000) {
        const remainingBytes =
          totalBytes > 0 ? Math.max(totalBytes - downloadedBytes, 0) : null;
        const message =
          totalBytes > 0
            ? `Downloading ${filename}: ${formatMegabytes(downloadedBytes)} / ${formatMegabytes(totalBytes)}, ${formatMegabytes(remainingBytes ?? 0)} remaining.`
            : `Downloading ${filename}: ${formatMegabytes(downloadedBytes)} received.`;

        await updateImportJob(jobId, {
          phase: "downloading",
          status: "running",
          message,
          currentFile: filename,
          downloadedBytes,
          totalDownloadBytes: totalBytes,
        });
        await appendImportLog(jobId, "downloading", message);
        lastLogAt = now;
      }
    }

    await new Promise<void>((resolvePromise, rejectPromise) => {
      writer.end(() => resolvePromise());
      writer.once("error", rejectPromise);
    });
    await rename(temporaryDestination, destination);
  } catch (error) {
    writer.destroy();
    response.destroy();
    await rm(temporaryDestination, { force: true });
    throw error;
  }

  await appendImportLog(
    jobId,
    "downloading",
    `Finished downloading ${filename} (${formatMegabytes(downloadedBytes)}).`,
  );
  await updateImportJob(jobId, {
    phase: "downloading",
    status: "running",
    message:
      totalBytes > 0
        ? `Finished downloading ${filename}: ${formatMegabytes(downloadedBytes)} / ${formatMegabytes(totalBytes)}.`
        : `Finished downloading ${filename}: ${formatMegabytes(downloadedBytes)} received.`,
    currentFile: filename,
    downloadedBytes,
    totalDownloadBytes: totalBytes,
  });

  return destination;
}

function createTsvReader(filePath: string) {
  return createInterface({
    input: createReadStream(filePath),
    crlfDelay: Infinity,
  });
}

async function countRows(filePath: string) {
  const stream = createReadStream(filePath);
  let lines = 0;
  let sawData = false;
  let lastByteWasNewline = false;

  for await (const chunk of stream) {
    sawData = true;

    for (let index = 0; index < chunk.length; index += 1) {
      if (chunk[index] === 0x0a) {
        lines += 1;
      }
    }

    lastByteWasNewline = chunk[chunk.length - 1] === 0x0a;
  }

  const totalLines = sawData && !lastByteWasNewline ? lines + 1 : lines;
  return Math.max(totalLines - 1, 0);
}

function normalizeValue(value: string) {
  if (!value || value === "\\N") {
    return null;
  }

  return value;
}

function resolveExtractedFilePath(filePath: string) {
  return filePath.endsWith(".gz") ? filePath.slice(0, -3) : `${filePath}.tsv`;
}

async function ensureExtractedDataset(filePath: string, filename: string, jobId: string) {
  const extractedPath = resolveExtractedFilePath(filePath);

  try {
    await stat(extractedPath);
    await updateImportJob(jobId, {
      status: "running",
      phase: "preparing",
      message: `Using cached extracted dataset ${basename(extractedPath)}.`,
      currentFile: filename,
      currentTable: null,
    });
    await appendImportLog(
      jobId,
      "preparing",
      `Using cached extracted file ${basename(extractedPath)} for ${filename}.`,
    );
    return extractedPath;
  } catch {
    // Continue to extract.
  }

  const tempExtractedPath = `${extractedPath}.tmp`;

  await updateImportJob(jobId, {
    status: "running",
    phase: "preparing",
    message: `Extracting ${filename} before counting rows and importing.`,
    currentFile: filename,
    currentTable: null,
  });
  await appendImportLog(
    jobId,
    "preparing",
    `Extracting ${filename} to ${basename(extractedPath)} so row counting and import reuse the same uncompressed file.`,
  );

  try {
    await rm(tempExtractedPath, { force: true });
    await pipeline(
      createReadStream(filePath),
      createGunzip(),
      createWriteStream(tempExtractedPath),
    );
    await rename(tempExtractedPath, extractedPath);
  } catch (error) {
    await rm(tempExtractedPath, { force: true });
    throw error;
  }

  await appendImportLog(
    jobId,
    "preparing",
    `Finished extracting ${filename} to ${basename(extractedPath)}.`,
  );

  return extractedPath;
}

async function importDatasetFile(
  client: ReturnType<typeof createImdbClient>,
  jobId: string,
  fileIndex: number,
  filePath: string,
  config: (typeof IMDB_DATASETS)[number],
) {
  await updateImportJob(jobId, {
    status: "running",
    phase: "preparing",
    message: `Counting rows in ${config.filename} before importing into ${config.table}.`,
    currentFile: config.filename,
    currentTable: config.table,
    fileIndex,
    totalFiles: IMDB_DATASETS.length,
    rowsProcessed: 0,
    totalRows: 0,
    error: null,
  });
  await appendImportLog(
    jobId,
    "preparing",
    `Counting rows in ${config.filename} before importing into ${config.table}.`,
  );

  const extractedFilePath = await ensureExtractedDataset(filePath, config.filename, jobId);
  const totalRows = await countRows(extractedFilePath);
  const insertSql = `INSERT INTO ${config.table} (${config.columns
    .map(([, column]) => column)
    .join(", ")}) VALUES (${config.columns.map(() => "?").join(", ")})`;
  const reader = createTsvReader(extractedFilePath);
  // Do NOT use client.transaction() here. In @libsql/client's local driver,
  // transaction() hands the current connection to the Transaction object and
  // lazily opens a brand-new connection for the next call. The staged DB runs
  // with PRAGMA locking_mode=EXCLUSIVE, so the first connection keeps its
  // exclusive lock after commit (tx.close() does not close it), and the next
  // file's BEGIN IMMEDIATE on the new connection fails with SQLITE_BUSY.
  // client.batch() runs on the client's own connection and wraps each batch
  // in its own transaction, which is fine for a throwaway staged database.
  let processed = 0;
  let lineIndex = -1;
  let headers: string[] = [];
  let batch: InStatement[] = [];
  let lastLogAt = Date.now();

  await updateImportJob(jobId, {
    status: "running",
    phase: "importing",
    message: `Importing ${config.filename} into ${config.table}.`,
    currentFile: config.filename,
    currentTable: config.table,
    fileIndex,
    totalFiles: IMDB_DATASETS.length,
    rowsProcessed: 0,
    totalRows,
    error: null,
  });
  await appendImportLog(
    jobId,
    "importing",
    `Importing ${config.filename} into ${config.table} (${totalRows.toLocaleString()} rows). ${IMDB_DATASETS.length - fileIndex} tables remain after this one.`,
  );

  try {
    for await (const line of reader) {
      lineIndex += 1;

      if (lineIndex === 0) {
        headers = line.split("\t").map((value) => value.trim());
        continue;
      }

      const values = line.split("\t");
      const row = new Map<string, string | null>();

      headers.forEach((header, index) => {
        row.set(header, normalizeValue(values[index]?.trim() ?? ""));
      });

      batch.push({
        sql: insertSql,
        args: config.columns.map(([header]) => row.get(header) ?? null),
      });
      processed += 1;

      if (batch.length >= INSERT_BATCH_SIZE) {
        await client.batch(batch, "write");
        batch = [];
      }

      const now = Date.now();
      if (
        processed === totalRows ||
        processed % PROGRESS_UPDATE_EVERY_ROWS === 0 ||
        now - lastLogAt >= 1000
      ) {
        const remainingRows = Math.max(totalRows - processed, 0);
        const remainingTables = Math.max(IMDB_DATASETS.length - fileIndex, 0);
        const message = `Importing ${config.table}: ${processed.toLocaleString()} / ${totalRows.toLocaleString()} rows, ${remainingRows.toLocaleString()} rows remaining, ${remainingTables} tables left after this file.`;

        await updateImportJob(jobId, {
          fileIndex,
          rowsProcessed: processed,
          totalRows,
          message,
          currentFile: config.filename,
          currentTable: config.table,
        });

        if (now - lastLogAt >= 1000 || processed === totalRows) {
          await appendImportLog(jobId, "importing", message);
          lastLogAt = now;
        }
      }
    }

    if (batch.length > 0) {
      await client.batch(batch, "write");
    }

    await appendImportLog(
      jobId,
      "importing",
      `Completed ${config.table}. ${Math.max(IMDB_DATASETS.length - fileIndex, 0)} tables remain.`,
    );
  } finally {
    reader.close();
  }
}

async function resetImdbDatabase(client: ReturnType<typeof createImdbClient>) {
  await client.executeMultiple(`
    PRAGMA page_size=32768;
    PRAGMA encoding="UTF-8";
    PRAGMA foreign_keys=OFF;
    PRAGMA synchronous=OFF;
    PRAGMA journal_mode=MEMORY;
    PRAGMA temp_store=MEMORY;
    PRAGMA locking_mode=EXCLUSIVE;
    PRAGMA cache_size=-262144;
    PRAGMA mmap_size=268435456;
    DROP TRIGGER IF EXISTS people_ai;
    DROP TRIGGER IF EXISTS people_ad;
    DROP TRIGGER IF EXISTS people_au;
    DROP TABLE IF EXISTS people_fts;
    DROP INDEX IF EXISTS idx_ratings_rating_votes;
    DROP INDEX IF EXISTS idx_titles_type_premiered;
    DROP TABLE IF EXISTS ratings;
    DROP TABLE IF EXISTS episodes;
    DROP TABLE IF EXISTS crew;
    DROP TABLE IF EXISTS akas;
    DROP TABLE IF EXISTS titles;
    DROP TABLE IF EXISTS people;
    CREATE TABLE people (
      person_id TEXT PRIMARY KEY NOT NULL,
      name TEXT,
      born INTEGER,
      died INTEGER
    );
    CREATE TABLE titles (
      title_id TEXT PRIMARY KEY NOT NULL,
      type TEXT,
      primary_title TEXT,
      original_title TEXT,
      is_adult INTEGER,
      premiered INTEGER,
      ended INTEGER,
      runtime_minutes INTEGER,
      genres TEXT
    );
    CREATE TABLE akas (
      title_id TEXT,
      title TEXT,
      region TEXT,
      language TEXT,
      types TEXT,
      attributes TEXT,
      is_original_title INTEGER
    );
    CREATE TABLE crew (
      title_id TEXT,
      ordering INTEGER,
      person_id TEXT,
      category TEXT,
      job TEXT,
      characters TEXT
    );
    CREATE TABLE episodes (
      episode_title_id TEXT,
      show_title_id TEXT,
      season_number INTEGER,
      episode_number INTEGER
    );
    CREATE TABLE ratings (
      title_id TEXT PRIMARY KEY NOT NULL,
      rating REAL,
      votes INTEGER
    );
  `);
}

async function createImdbIndexes(jobId: string, client: ReturnType<typeof createImdbClient>) {
  const statements = [
    "CREATE INDEX ix_people_name ON people (name)",
    "CREATE INDEX ix_people_person_id ON people (person_id)",
    "CREATE INDEX ix_titles_original_title ON titles (original_title)",
    "CREATE INDEX ix_titles_primary_title ON titles (primary_title)",
    "CREATE INDEX ix_titles_type ON titles (type)",
    "CREATE INDEX ix_akas_title ON akas (title)",
    "CREATE INDEX ix_akas_title_id ON akas (title_id)",
    "CREATE INDEX ix_crew_category ON crew (category)",
    "CREATE INDEX ix_crew_person_id ON crew (person_id)",
    "CREATE INDEX ix_crew_title_id ON crew (title_id)",
    "CREATE INDEX ix_episodes_episode_title_id ON episodes (episode_title_id)",
    "CREATE INDEX ix_episodes_show_title_id ON episodes (show_title_id)",
    "CREATE INDEX idx_ratings_rating_votes ON ratings (rating DESC, votes, title_id)",
    "CREATE INDEX idx_titles_type_premiered ON titles (type, premiered, title_id)",
  ];

  for (const [index, statement] of statements.entries()) {
    const message = `Creating index ${index + 1} of ${statements.length}. ${statements.length - index - 1} indexes remain.`;
    await updateImportJob(jobId, {
      status: "running",
      phase: "indexing",
      message,
      currentFile: null,
      currentTable: null,
      fileIndex: index + 1,
      totalFiles: statements.length,
      rowsProcessed: index,
      totalRows: statements.length,
    });
    await appendImportLog(jobId, "indexing", message);
    await client.execute(statement);
  }

  await client.executeMultiple(`
    CREATE VIRTUAL TABLE people_fts USING fts5(
      person_id UNINDEXED,
      name,
      content='people',
      tokenize='trigram'
    );
    INSERT INTO people_fts(person_id, name) SELECT person_id, name FROM people;
    CREATE TRIGGER people_ai AFTER INSERT ON people BEGIN
      INSERT INTO people_fts(person_id, name) VALUES (new.person_id, new.name);
    END;
    CREATE TRIGGER people_ad AFTER DELETE ON people BEGIN
      INSERT INTO people_fts(people_fts, person_id, name) VALUES ('delete', old.person_id, old.name);
    END;
    CREATE TRIGGER people_au AFTER UPDATE ON people BEGIN
      INSERT INTO people_fts(people_fts, person_id, name) VALUES ('delete', old.person_id, old.name);
      INSERT INTO people_fts(person_id, name) VALUES (new.person_id, new.name);
    END;
  `);
}

async function analyzeDatabase(jobId: string, client: ReturnType<typeof createImdbClient>) {
  await updateImportJob(jobId, {
    status: "running",
    phase: "analyzing",
    message: "Running ANALYZE for the SQLite query planner.",
    currentFile: null,
    currentTable: null,
    rowsProcessed: 0,
    totalRows: 1,
  });
  await appendImportLog(jobId, "analyzing", "Running SQLite ANALYZE.");
  await client.execute("ANALYZE");
}

async function promoteImportedDatabase(
  jobId: string,
  tempDbPath: string,
  targetDbPath: string,
) {
  await appendImportLog(
    jobId,
    "completed",
    `Promoting ${basename(tempDbPath)} to ${basename(targetDbPath)}.`,
  );

  for (const path of [
    `${targetDbPath}-wal`,
    `${targetDbPath}-shm`,
    `${tempDbPath}-wal`,
    `${tempDbPath}-shm`,
    `${tempDbPath}-journal`,
  ]) {
    await rm(path, { force: true });
  }

  await rename(tempDbPath, targetDbPath);
  await rm(`${targetDbPath}-wal`, { force: true });
  await rm(`${targetDbPath}-shm`, { force: true });
}

async function runImdbImport(jobId: string, proxyUrl: string | null) {
  let client: ReturnType<typeof createImdbClient> | undefined;
  let tempDbPath: string | undefined;

  try {
    const targetDbUrl = getImdbDbFileUrl();
    const targetDbPath = resolveSqliteFilePath(targetDbUrl);
    const tempDir = getImdbTempDir();
    tempDbPath = resolve(tempDir, `imdb-import-${jobId}.db`);
    const tempDbUrl = `file:${tempDbPath}`;
    const cacheDir = getImdbCacheDir();

    await mkdir(dirname(targetDbPath), { recursive: true });
    await mkdir(tempDir, { recursive: true });
    await mkdir(cacheDir, { recursive: true });

    for (const path of [
      tempDbPath,
      `${tempDbPath}-wal`,
      `${tempDbPath}-shm`,
      `${tempDbPath}-journal`,
    ]) {
      await rm(path, { force: true });
    }

    client = createImdbClient(tempDbUrl);

    await updateImportJob(jobId, {
      status: "running",
      phase: "preparing",
      message: `Preparing staged SQLite schema in ${tempDir} for a fresh IMDb import.`,
      currentFile: null,
      currentTable: null,
      totalFiles: IMDB_DATASETS.length,
      rowsProcessed: 0,
      totalRows: 0,
      downloadedBytes: 0,
      totalDownloadBytes: 0,
      error: null,
      finishedAt: null,
    });
    await appendImportLog(
      jobId,
      "preparing",
      `Creating staged import database at ${tempDbPath} with journal_mode=DELETE. External downloads will ${proxyUrl ? "use the configured proxy" : "connect directly"}.`,
    );

    await resetImdbDatabase(client);

    for (const [index, config] of IMDB_DATASETS.entries()) {
      const filePath = await ensureDownloaded(
        config.filename,
        cacheDir,
        jobId,
        proxyUrl,
      );
      await importDatasetFile(client, jobId, index + 1, filePath, config);
    }

    await createImdbIndexes(jobId, client);
    await analyzeDatabase(jobId, client);
    await client.execute("PRAGMA journal_mode=DELETE");
    await appendImportLog(
      jobId,
      "completed",
      `Import finished in the staged database. Replacing ${targetDbPath}.`,
    );

    client.close();
    client = undefined;
    await promoteImportedDatabase(jobId, tempDbPath, targetDbPath);

    await updateImportJob(jobId, {
      status: "completed",
      phase: "completed",
      message: "IMDb import finished successfully.",
      currentFile: null,
      currentTable: null,
      rowsProcessed: IMDB_DATASETS.length,
      totalRows: IMDB_DATASETS.length,
      fileIndex: IMDB_DATASETS.length,
      totalFiles: IMDB_DATASETS.length,
      finishedAt: new Date(),
      error: null,
    });
    await appendImportLog(jobId, "completed", "IMDb import finished successfully.");
  } catch (error) {
    await updateImportJob(jobId, {
      status: "failed",
      phase: "failed",
      message: "IMDb import failed.",
      error: error instanceof Error ? error.message : "Unknown import error",
      finishedAt: new Date(),
    });
    await appendImportLog(
      jobId,
      "failed",
      error instanceof Error ? error.message : "Unknown import error",
    );
    throw error;
  } finally {
    try {
      client?.close();
    } catch {
      // Ignore duplicate close after promotion.
    }
  }
}

export async function clearImportDownloads() {
  await rm(getImdbCacheDir(), { recursive: true, force: true });
}
