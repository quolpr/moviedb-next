import { getImdbDb } from "@/db/imdb";
import { titles, people, crew, ratings, episodes } from "@/db/schema";
import { eq, and, sql, inArray, isNotNull, gt, gte, lte } from "drizzle-orm";

const PAGE_SIZE = 50;

export type MovieResult = {
  title_id: string;
  primary_title: string;
  original_title: string;
  premiered: number;
  genres: string | null;
  rating: number;
  votes: number;
  names: string;
  display_type: string;
  type: string;
};

export async function getMovieResults(
  directorNames: string[],
  yearFrom: number | null,
  yearTo: number | null,
  { limit = PAGE_SIZE, offset = 0 }: { limit?: number; offset?: number } = {},
): Promise<{ movies: MovieResult[]; hasMore: boolean }> {
  const normalizedDirectorNames = directorNames
    .map((name) => name.trim())
    .filter(Boolean);

  if (normalizedDirectorNames.length === 0) {
    return { movies: [], hasMore: false };
  }

  const imdbDb = getImdbDb();

  const conditions = [
    sql`${crew.category} IN ('director', 'writer', 'creator')`,
    sql`${titles.type} != 'tvEpisode'`,
    isNotNull(ratings.rating),
    gt(ratings.votes, 1000),
  ];

  if (yearFrom) {
    conditions.push(gte(titles.premiered, yearFrom));
  }
  if (yearTo) {
    conditions.push(lte(titles.premiered, yearTo));
  }

  conditions.push(inArray(people.name, normalizedDirectorNames));

  const results = (await imdbDb
    .select({
      title_id: titles.titleId,
      primary_title: titles.primaryTitle,
      original_title: titles.originalTitle,
      premiered: titles.premiered,
      genres: titles.genres,
      rating: ratings.rating,
      votes: ratings.votes,
      names: sql<string>`GROUP_CONCAT(DISTINCT ${people.name})`,
      display_type: sql<string>`
        CASE
          WHEN ${titles.type} IN ('movie', 'short', 'tvMovie', 'video') THEN 'Film'
          WHEN ${titles.type} IN ('tvSeries', 'tvMiniSeries', 'tvSpecial', 'tvShort', 'tvPilot') THEN 'TV Series'
          WHEN ${titles.type} = 'videoGame' THEN 'Video Game'
          ELSE ${titles.type}
        END
      `,
      type: titles.type,
    })
    .from(people)
    .innerJoin(crew, eq(crew.personId, people.personId))
    .leftJoin(episodes, eq(episodes.episodeTitleId, crew.titleId))
    .innerJoin(
      titles,
      sql`${titles.titleId} = COALESCE(${episodes.showTitleId}, ${crew.titleId})`,
    )
    .innerJoin(ratings, eq(titles.titleId, ratings.titleId))
    .where(and(...conditions))
    .groupBy(
      titles.titleId,
      titles.primaryTitle,
      titles.originalTitle,
      titles.premiered,
      titles.genres,
      ratings.rating,
      ratings.votes,
      sql`CASE
        WHEN ${titles.type} IN ('movie', 'short', 'tvMovie', 'video') THEN 'Film'
        WHEN ${titles.type} IN ('tvSeries', 'tvMiniSeries', 'tvSpecial', 'tvShort', 'tvPilot') THEN 'TV Series'
        WHEN ${titles.type} = 'videoGame' THEN 'Video Game'
        ELSE ${titles.type}
      END`,
      titles.type,
    )
    .orderBy(sql`${ratings.rating} DESC`)
    .limit(limit + 1)
    .offset(offset)) as unknown as MovieResult[];

  const hasMore = results.length > limit;
  const movies = hasMore ? results.slice(0, limit) : results;

  return { movies, hasMore };
}
