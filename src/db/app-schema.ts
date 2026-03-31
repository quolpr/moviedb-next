import { index, integer, sqliteTable, text, primaryKey } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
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
