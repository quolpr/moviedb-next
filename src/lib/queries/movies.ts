import { imdbDb, imdbDbInit } from "@/db/imdb";
import { titles, people, crew, ratings } from "@/db/schema";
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
  name: string;
  category: string;
  original_type: string;
};

export async function getMovieResults(
  directorNames: string[],
  yearFrom: number | null,
  yearTo: number | null,
  { limit = PAGE_SIZE, offset = 0 }: { limit?: number; offset?: number } = {},
): Promise<{ movies: MovieResult[]; hasMore: boolean }> {
  await imdbDbInit;

  const conditions = [
    sql`(${crew.category} = 'director' OR ${crew.category} = 'writer')`,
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

  if (directorNames.length > 0) {
    conditions.push(inArray(people.name, directorNames));
  }

  const results = (await imdbDb
    .selectDistinct({
      title_id: titles.titleId,
      primary_title: titles.primaryTitle,
      original_title: titles.originalTitle,
      premiered: titles.premiered,
      genres: titles.genres,
      rating: ratings.rating,
      votes: ratings.votes,
      name: people.name,
      category: sql<string>`
        CASE
          WHEN ${titles.type} IN ('movie', 'short', 'tvMovie', 'video') THEN 'Film'
          WHEN ${titles.type} IN ('tvSeries', 'tvMiniSeries', 'tvSpecial', 'tvShort', 'tvPilot') THEN 'TV Series'
          WHEN ${titles.type} = 'videoGame' THEN 'Video Game'
          ELSE ${titles.type}
        END
      `,
      original_type: titles.type,
    })
    .from(people)
    .innerJoin(crew, eq(people.personId, crew.personId))
    .innerJoin(titles, eq(crew.titleId, titles.titleId))
    .leftJoin(ratings, eq(titles.titleId, ratings.titleId))
    .where(and(...conditions))
    .orderBy(sql`${ratings.rating} DESC`)
    .limit(limit + 1)
    .offset(offset)) as unknown as MovieResult[];

  const hasMore = results.length > limit;
  const movies = hasMore ? results.slice(0, limit) : results;

  return { movies, hasMore };
}
