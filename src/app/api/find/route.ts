import { appDb } from "@/db/app";
import { imdbDb } from "@/db/imdb";
import { tmdbCache } from "@/db/app-schema";
import { crew, people, ratings } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { fetchTMDB, type FlatResult } from "@/lib/tmdb";

const MAX_PARALLEL = 10;

async function getOrFetchTMDBData(
  imdbId: string,
  lang: string
): Promise<FlatResult[]> {
  // Check cache
  const cached = await appDb
    .select({ type: tmdbCache.type, data: tmdbCache.data })
    .from(tmdbCache)
    .where(
      and(
        eq(tmdbCache.imdbId, imdbId),
        eq(tmdbCache.lang, lang)
      )
    );

  if (cached.length > 0) {
    return cached.map((row) => ({
      imdb_id: imdbId,
      type: row.type,
      ...JSON.parse(row.data),
    }));
  }

  // Fetch from TMDB
  const results = await fetchTMDB(imdbId, lang);

  // Cache results
  if (results.length > 0) {
    await appDb
      .insert(tmdbCache)
      .values(
        results.map((result) => {
          const { imdb_id, type, ...data } = result;
          return {
            imdbId: imdb_id,
            type,
            lang,
            data: JSON.stringify(data),
          };
        })
      )
      .onConflictDoUpdate({
        target: [tmdbCache.imdbId, tmdbCache.type, tmdbCache.lang],
        set: {
          data: sql`excluded.data`,
          createdAt: sql`excluded.created_at`,
        },
      });
  }

  return results;
}

async function fetchCrewInfoAndRating(imdbId: string) {
  const crewRows = await imdbDb
    .select({
      type: crew.category,
      name: people.name,
      id: people.personId,
    })
    .from(crew)
    .innerJoin(people, eq(crew.personId, people.personId))
    .where(eq(crew.titleId, imdbId));

  const ratingRow = await imdbDb
    .select({ rating: ratings.rating })
    .from(ratings)
    .where(eq(ratings.titleId, imdbId))
    .limit(1);

  return {
    crew: crewRows,
    imdbRating: ratingRow[0]?.rating ?? null,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const ids = searchParams.get("ids");
  const lang = searchParams.get("lang") || "en";

  if (!ids) {
    return Response.json({ error: "missing 'ids' parameter" }, { status: 400 });
  }

  const idList = ids.split(",").filter(Boolean);

  // Process in batches of MAX_PARALLEL
  const allResults: FlatResult[] = [];

  for (let i = 0; i < idList.length; i += MAX_PARALLEL) {
    const batch = idList.slice(i, i + MAX_PARALLEL);
    const batchResults = await Promise.all(
      batch.map(async (id) => {
        try {
          const tmdbResults = await getOrFetchTMDBData(id, lang);
          const { crew: crewInfo, imdbRating } = await fetchCrewInfoAndRating(id);

          return tmdbResults.map((result) => ({
            ...result,
            crew: crewInfo,
            imdb_rating: imdbRating,
          }));
        } catch (err) {
          console.error(`Error fetching data for ${id}:`, err);
          return [];
        }
      })
    );

    allResults.push(...batchResults.flat());
  }

  return Response.json(allResults);
}
