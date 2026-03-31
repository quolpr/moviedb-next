import { drizzle } from "drizzle-orm/libsql";
import { sql } from "drizzle-orm";
import * as schema from "./schema";

export const imdbDb = drizzle(process.env.IMDB_DB_FILE_NAME!, {
  schema: schema,
  logger: true,
});

// Create indexes and FTS table if they don't exist
export const imdbDbInit = Promise.all([
  imdbDb.run(
    sql`CREATE INDEX IF NOT EXISTS idx_ratings_rating_votes ON ratings (rating DESC, votes, title_id)`
  ),
  imdbDb.run(
    sql`CREATE INDEX IF NOT EXISTS idx_titles_type_premiered ON titles (type, premiered, title_id)`
  ),
  imdbDb.run(sql`CREATE VIRTUAL TABLE IF NOT EXISTS people_fts USING fts5(
    person_id UNINDEXED,
    name,
    content='people',
    tokenize='trigram'
  )`),
]).then(async () => {
  // Backfill FTS if empty
  const row = await imdbDb.get<{ person_id: string }>(
    sql`SELECT person_id FROM people_fts LIMIT 1`
  );
  if (!row) {
    await imdbDb.run(
      sql`INSERT INTO people_fts(person_id, name) SELECT person_id, name FROM people`
    );
  }

  // Create triggers if they don't exist
  await Promise.all([
    imdbDb.run(sql`CREATE TRIGGER IF NOT EXISTS people_ai AFTER INSERT ON people BEGIN
      INSERT INTO people_fts(person_id, name) VALUES (new.person_id, new.name);
    END`),
    imdbDb.run(sql`CREATE TRIGGER IF NOT EXISTS people_ad AFTER DELETE ON people BEGIN
      INSERT INTO people_fts(people_fts, person_id, name) VALUES('delete', old.person_id, old.name);
    END`),
    imdbDb.run(sql`CREATE TRIGGER IF NOT EXISTS people_au AFTER UPDATE ON people BEGIN
      INSERT INTO people_fts(people_fts, person_id, name) VALUES('delete', old.person_id, old.name);
      INSERT INTO people_fts(person_id, name) VALUES (new.person_id, new.name);
    END`),
  ]);
});
