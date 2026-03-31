import { imdbDb } from "@/db/imdb";
import { people, crew } from "@/db/schema";
import { eq, sql } from "drizzle-orm";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();

  if (!q || q.length < 2) {
    return Response.json([]);
  }

  const results = await imdbDb
    .selectDistinct({ name: people.name })
    .from(people)
    .innerJoin(crew, eq(people.personId, crew.personId))
    .where(
      sql`${people.name} LIKE ${`%${q}%`} AND (${crew.category} = 'director' OR ${crew.category} = 'writer')`
    )
    .limit(10);

  return Response.json(results.map((r) => r.name).filter(Boolean));
}
