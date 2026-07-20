import { appDb } from "@/db/app";
import { tmdbCache } from "@/db/app-schema";
import { getImdbDb } from "@/db/imdb";
import { crew, people, ratings } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import type { MovieResult } from "@/lib/queries/movies";
import { fetchTMDB, type FlatResult } from "@/lib/tmdb";

const MAX_PARALLEL = 10;

type CrewMember = {
  type: string;
  name: string;
  id: string;
};

export type TMDBData = {
  imdb_id: string;
  type: string;
  poster_path?: string;
  overview?: string;
  title?: string;
  name?: string;
  vote_average?: number;
  crew?: CrewMember[];
  imdb_rating?: number | null;
};

export type EnrichedMovieResult = MovieResult & {
  tmdb: TMDBData | null;
  directors: string[];
};

async function getOrFetchTMDBData(
  imdbId: string,
  lang: string,
): Promise<FlatResult[]> {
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

  let results: FlatResult[];

  try {
    results = await fetchTMDB(imdbId, lang);
  } catch (error) {
    console.error(`TMDB lookup failed for ${imdbId}:`, error);
    return [];
  }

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
    crew: crewRows.flatMap((member) => {
      if (!member.type || !member.name) {
        return [];
      }

      return [
        {
          type: member.type,
          name: member.name,
          id: member.id,
        },
      ];
    }),
    imdbRating: ratingRow[0]?.rating ?? null,
  };
}

function pickBestTMDBResult(
  movie: MovieResult,
  results: FlatResult[],
): TMDBData | null {
  if (results.length === 0) {
    return null;
  }

  const preferredType = movie.type.startsWith("tv") ? "tv" : "movie";
  const match =
    results.find((result) => result.type === preferredType) ??
    results.find((result) => result.type !== "person") ??
    results[0];

  return match as TMDBData;
}

function getDirectors(tmdb: TMDBData | null, fallbackNames: string): string[] {
  if (!tmdb?.crew) {
    return fallbackNames.split(",").map((name) => name.trim()).filter(Boolean);
  }

  let directors = tmdb.crew
    .filter((member) => member.type === "director")
    .map((member) => member.name);

  if (directors.length === 0) {
    directors = tmdb.crew
      .filter((member) => member.type === "writer")
      .map((member) => member.name);
  }

  if (directors.length === 0) {
    return fallbackNames.split(",").map((name) => name.trim()).filter(Boolean);
  }

  return directors;
}

export async function enrichMovies(
  movies: MovieResult[],
  lang: string = "ru",
): Promise<EnrichedMovieResult[]> {
  const metadata = new Map<string, TMDBData | null>();

  for (let i = 0; i < movies.length; i += MAX_PARALLEL) {
    const batch = movies.slice(i, i + MAX_PARALLEL);

    const batchEntries = await Promise.all(
      batch.map(async (movie) => {
        const [tmdbResults, extraInfo] = await Promise.all([
          getOrFetchTMDBData(movie.title_id, lang),
          fetchCrewInfoAndRating(movie.title_id),
        ]);

        const tmdb = pickBestTMDBResult(movie, tmdbResults);
        if (!tmdb) {
          return [movie.title_id, null] as const;
        }

        return [
          movie.title_id,
          {
            ...tmdb,
            crew: extraInfo.crew,
            imdb_rating: extraInfo.imdbRating,
          },
        ] as const;
      }),
    );

    for (const [titleId, value] of batchEntries) {
      metadata.set(titleId, value);
    }
  }

  return movies.map((movie) => {
    const tmdb = metadata.get(movie.title_id) ?? null;
    return {
      ...movie,
      tmdb,
      directors: getDirectors(tmdb, movie.names),
    };
  });
}
