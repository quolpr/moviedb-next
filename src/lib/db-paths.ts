import { isAbsolute, resolve } from "node:path";

const DEFAULT_DBS_DIR = "dbs";

function stripSqliteFilePrefix(url: string) {
  return url.slice("file:".length).split("?")[0]!;
}

function getAbsolutePath(pathname: string) {
  return isAbsolute(pathname)
    ? pathname
    : resolve(/* turbopackIgnore: true */ process.cwd(), pathname);
}

export function getDbsDir() {
  return getAbsolutePath(process.env.DBS_DIR || DEFAULT_DBS_DIR);
}

export function resolveSqliteFilePath(url: string) {
  if (!url.startsWith("file:")) {
    throw new Error("Only file: SQLite URLs are supported.");
  }

  return getAbsolutePath(stripSqliteFilePrefix(url));
}

function getSqliteFileUrl(envValue: string | undefined, defaultFileName: string) {
  if (envValue) {
    return envValue.startsWith("file:") ? envValue : `file:${getAbsolutePath(envValue)}`;
  }

  return `file:${resolve(getDbsDir(), defaultFileName)}`;
}

export function getAppDbFileUrl() {
  return getSqliteFileUrl(process.env.APP_DB_FILE_NAME, "app.db");
}

export function getImdbDbFileUrl() {
  return getSqliteFileUrl(process.env.IMDB_DB_FILE_NAME, "imdb.db");
}

export function getImdbDownloadsDir() {
  return resolve(getDbsDir(), "imdb-downloads");
}

export function getImdbTempDir() {
  return resolve(getDbsDir(), "tmps");
}
