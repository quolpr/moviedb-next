import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { appDb } from "@/db/app";
import { lists, listDirectors } from "@/db/app-schema";
import { ListView } from "@/components/list-view";
import { getOptionalSession } from "@/lib/dal";
import { enrichMovies } from "@/lib/movie-details";
import { getMovieResults } from "@/lib/queries/movies";

type ListPageSearchParams = {
  director?: string | string[];
  yearFrom?: string;
  yearTo?: string;
};

export default async function ListDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<ListPageSearchParams>;
}) {
  const [{ id }, currentSearchParams, session] = await Promise.all([
    params,
    searchParams,
    getOptionalSession(),
  ]);

  const list = await appDb.query.lists.findFirst({
    where: eq(lists.id, id),
  });

  if (!list) {
    notFound();
  }

  const isOwner = session?.userId === list.userId;

  if (!list.isPublic && !isOwner) {
    return (
      <div className="container mx-auto max-w-4xl px-6 py-16 text-center">
        <h1 className="mb-4 font-heading text-3xl font-bold">Access Denied</h1>
        <p className="text-lg text-muted-foreground">This list is private.</p>
      </div>
    );
  }

  const directors = await appDb.query.listDirectors.findMany({
    where: eq(listDirectors.listId, id),
  });
  const savedDirectorNames = directors.map((director) => director.directorName);

  const searchDirectors = currentSearchParams.director;
  const activeDirectors =
    typeof searchDirectors === "string"
      ? [searchDirectors]
      : Array.isArray(searchDirectors)
        ? searchDirectors.filter(Boolean)
        : savedDirectorNames;

  const rawYearFrom = Number(currentSearchParams.yearFrom);
  const rawYearTo = Number(currentSearchParams.yearTo);

  const activeYearFrom = Number.isFinite(rawYearFrom) ? rawYearFrom : list.yearFrom;
  const activeYearTo = Number.isFinite(rawYearTo) ? rawYearTo : list.yearTo;

  const { movies, hasMore } = await getMovieResults(
    activeDirectors,
    activeYearFrom,
    activeYearTo,
    { limit: 50, offset: 0 },
  );
  const enrichedMovies = await enrichMovies(movies);

  return (
    <div className="py-12">
      <div className="px-6 mb-10">
        <h1 className="font-heading text-4xl font-bold mb-8 tracking-tight text-center">
          {list.name}
        </h1>
      </div>

      <ListView
        listId={id}
        savedDirectors={savedDirectorNames}
        currentDirectors={activeDirectors}
        isPublic={list.isPublic}
        savedYearFrom={list.yearFrom}
        savedYearTo={list.yearTo}
        currentYearFrom={activeYearFrom}
        currentYearTo={activeYearTo}
        readOnly={!isOwner}
        initialMovies={enrichedMovies}
        initialHasMore={hasMore}
      />
    </div>
  );
}
