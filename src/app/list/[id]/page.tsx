import { notFound } from "next/navigation";
import { appDb } from "@/db/app";
import { imdbDb } from "@/db/imdb";
import { lists, listDirectors } from "@/db/app-schema";
import { titles, people, crew, ratings } from "@/db/schema";
import { eq, and, sql, inArray, isNotNull, gt, gte, lte } from "drizzle-orm";
import { getOptionalSession } from "@/lib/dal";
import { ListControls } from "@/components/list-controls";
import { MovieGrid } from "@/components/movie-grid";

type MovieResult = {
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

async function getMovieResults(
  directorNames: string[],
  yearFrom: number | null,
  yearTo: number | null
): Promise<MovieResult[]> {
  if (directorNames.length === 0) return [];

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

  // Build director name filter
  conditions.push(
    inArray(people.name, directorNames)
  );

  const results = await imdbDb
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
    .orderBy(sql`${people.name}, ${ratings.rating} DESC`) as unknown as MovieResult[];

  return results;
}

export default async function ListDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await getOptionalSession();

  const list = await appDb.query.lists.findFirst({
    where: eq(lists.id, id),
  });

  if (!list) {
    notFound();
  }

  const isOwner = session?.userId === list.userId;

  // If private and not owner, deny access
  if (!list.isPublic && !isOwner) {
    return (
      <div className="container mx-auto max-w-4xl px-4 py-8 text-center">
        <h1 className="text-2xl font-bold mb-4">Access Denied</h1>
        <p className="text-muted-foreground">This list is private.</p>
      </div>
    );
  }

  const directors = await appDb.query.listDirectors.findMany({
    where: eq(listDirectors.listId, id),
  });

  const directorNames = directors.map((d) => d.directorName);

  const movies = await getMovieResults(
    directorNames,
    list.yearFrom,
    list.yearTo
  );

  return (
    <div className="container mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-2xl font-bold mb-6">{list.name}</h1>

      <div className="mb-8 max-w-xl">
        <ListControls
          listId={id}
          directors={directorNames}
          isPublic={list.isPublic}
          yearFrom={list.yearFrom}
          yearTo={list.yearTo}
          readOnly={!isOwner}
        />
      </div>

      <MovieGrid movies={movies} />
    </div>
  );
}
