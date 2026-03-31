import { imdbDb, imdbDbInit } from "@/db/imdb";
import { sql } from "drizzle-orm";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();

  if (!q || q.length < 2) {
    return Response.json([]);
  }

  await imdbDbInit;

  const results = await imdbDb.all<{ name: string }>(
    sql`SELECT DISTINCT f.name FROM people_fts f WHERE f.name MATCH ${q} AND EXISTS (SELECT 1 FROM crew c WHERE c.person_id = f.person_id AND c.category IN ('director', 'writer')) LIMIT 10`,
  );

  return Response.json(results.map((r) => r.name).filter(Boolean));
}
