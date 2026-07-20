import { index, integer, sqliteTable, text, primaryKey } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  isAdmin: integer("is_admin", { mode: "boolean" }).notNull().default(false),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const lists = sqliteTable(
  "lists",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    isPublic: integer("is_public", { mode: "boolean" }).notNull().default(false),
    yearFrom: integer("year_from"),
    yearTo: integer("year_to"),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("ix_lists_user_id").on(table.userId)]
);

export const listDirectors = sqliteTable(
  "list_directors",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    listId: text("list_id")
      .notNull()
      .references(() => lists.id, { onDelete: "cascade" }),
    directorName: text("director_name").notNull(),
  },
  (table) => [index("ix_list_directors_list_id").on(table.listId)]
);

export const tmdbCache = sqliteTable(
  "tmdb_cache",
  {
    imdbId: text("imdb_id").notNull(),
    type: text("type").notNull(),
    lang: text("lang").notNull(),
    data: text("data").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    primaryKey({ columns: [table.imdbId, table.type, table.lang] }),
  ]
);

export const imdbImportJobs = sqliteTable(
  "imdb_import_jobs",
  {
    id: text("id").primaryKey(),
    status: text("status").notNull(),
    phase: text("phase").notNull(),
    message: text("message").notNull(),
    currentFile: text("current_file"),
    currentTable: text("current_table"),
    fileIndex: integer("file_index").notNull().default(0),
    totalFiles: integer("total_files").notNull().default(0),
    rowsProcessed: integer("rows_processed").notNull().default(0),
    totalRows: integer("total_rows").notNull().default(0),
    downloadedBytes: integer("downloaded_bytes").notNull().default(0),
    totalDownloadBytes: integer("total_download_bytes").notNull().default(0),
    error: text("error"),
    startedByUserId: text("started_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    startedAt: integer("started_at", { mode: "timestamp" }).notNull(),
    finishedAt: integer("finished_at", { mode: "timestamp" }),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("ix_imdb_import_jobs_started_at").on(table.startedAt),
    index("ix_imdb_import_jobs_status").on(table.status),
  ]
);

export const imdbImportLogs = sqliteTable(
  "imdb_import_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    jobId: text("job_id")
      .notNull()
      .references(() => imdbImportJobs.id, { onDelete: "cascade" }),
    phase: text("phase").notNull(),
    message: text("message").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("ix_imdb_import_logs_job_id").on(table.jobId)]
);

export const proxySettings = sqliteTable("proxy_settings", {
  id: integer("id").primaryKey(),
  enabled: integer("enabled", { mode: "boolean" }).notNull().default(false),
  proxyUrl: text("proxy_url"),
  updatedAt: integer("updated_at", { mode: "timestamp" })
    .notNull()
    .$defaultFn(() => new Date()),
});
