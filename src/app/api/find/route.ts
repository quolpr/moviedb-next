import { appDb } from "@/db/app";
import { getImdbDb } from "@/db/imdb";
import { tmdbCache } from "@/db/app-schema";
import { crew, people, ratings } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { fetchTMDB, type FlatResult } from "@/lib/tmdb";

const MAX_PARALLEL = 10;

async function getOrFetchTMDBData(
  imdbId: string,
  lang: string,
): Promise<FlatResult[]> {
  // Check cache
  const cached = await appDb
    .select({ type: tmdbCache.type, data: tmdbCache.data })
    .from(tmdbCache)
    .where(and(eq(tmdbCache.imdbId, imdbId), eq(tmdbCache.lang, lang)));

  if (cached.length > 0) {
    return cached
      .filter((row) => row.type !== "_empty")
      .map((row) => ({
        imdb_id: imdbId,
        type: row.type,
        ...JSON.parse(row.data),
      }));
  }

  // Fetch from TMDB
  const results = await fetchTMDB(imdbId, lang);

  // Cache results (including empty results to avoid repeated API calls)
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
        }),
      )
      .onConflictDoUpdate({
        target: [tmdbCache.imdbId, tmdbCache.type, tmdbCache.lang],
        set: {
          data: sql`excluded.data`,
          createdAt: sql`excluded.created_at`,
        },
      });
  } else {
    // Cache a "not found" marker so we don't re-fetch
    await appDb
      .insert(tmdbCache)
      .values({
        imdbId: imdbId,
        type: "_empty",
        lang,
        data: "{}",
      })
      .onConflictDoNothing();
  }

  return results;
}

async function fetchCrewInfoAndRating(imdbId: string) {
  const imdbDb = getImdbDb();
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
  const totalStart = performance.now();
  const { searchParams } = new URL(request.url);
  const ids = searchParams.get("ids");
  const lang = searchParams.get("lang") || "ru";

  if (!ids) {
    return Response.json({ error: "missing 'ids' parameter" }, { status: 400 });
  }

  const idList = ids.split(",").filter(Boolean);
  console.log(`[find] Processing ${idList.length} ids`);

  // Process in batches of MAX_PARALLEL
  const allResults: FlatResult[] = [];

  for (let i = 0; i < idList.length; i += MAX_PARALLEL) {
    const batch = idList.slice(i, i + MAX_PARALLEL);
    const batchStart = performance.now();
    console.log(`[find] Batch ${i / MAX_PARALLEL + 1}: ${batch.length} ids`);

    const batchResults = await Promise.all(
      batch.map(async (id) => {
        try {
          const t0 = performance.now();
          const [tmdbResults, { crew: crewInfo, imdbRating }] =
            await Promise.all([
              getOrFetchTMDBData(id, lang),
              fetchCrewInfoAndRating(id),
            ]);
          const t1 = performance.now();

          console.log(
            `[find]   ${id}: total=${(t1 - t0).toFixed(0)}ms`,
          );

          return tmdbResults.map((result) => ({
            ...result,
            crew: crewInfo,
            imdb_rating: imdbRating,
          }));
        } catch (err) {
          console.error(`Error fetching data for ${id}:`, err);
          return [];
        }
      }),
    );

    console.log(`[find] Batch done in ${(performance.now() - batchStart).toFixed(0)}ms`);
    allResults.push(...batchResults.flat());
  }

  console.log(`[find] Total: ${(performance.now() - totalStart).toFixed(0)}ms for ${idList.length} ids`);
  return Response.json(allResults);
}
