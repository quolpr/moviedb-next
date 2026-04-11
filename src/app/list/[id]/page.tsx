import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { appDb } from "@/db/app";
import { lists, listDirectors } from "@/db/app-schema";
import { ListView } from "@/components/list-view";
import { getOptionalSession } from "@/lib/dal";
import { enrichMovies } from "@/lib/movie-details";
import { getMovieResults } from "@/lib/queries/movies";

export default async function ListDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ id }, session] = await Promise.all([params, getOptionalSession()]);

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

  const { movies, hasMore } = await getMovieResults(
    savedDirectorNames,
    list.yearFrom,
    list.yearTo,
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
        currentDirectors={savedDirectorNames}
        isPublic={list.isPublic}
        savedYearFrom={list.yearFrom}
        savedYearTo={list.yearTo}
        currentYearFrom={list.yearFrom}
        currentYearTo={list.yearTo}
        readOnly={!isOwner}
        initialMovies={enrichedMovies}
        initialHasMore={hasMore}
      />
    </div>
  );
}
