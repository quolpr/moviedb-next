import { Suspense } from "react";
import { notFound } from "next/navigation";
import { appDb } from "@/db/app";
import { lists, listDirectors } from "@/db/app-schema";
import { eq } from "drizzle-orm";
import { getOptionalSession } from "@/lib/dal";
import { getMovieResults } from "@/lib/queries/movies";
import { ListControls } from "@/components/list-controls";
import { MovieGrid } from "@/components/movie-grid";

async function MovieSection({
  listId,
  directorNames,
  yearFrom,
  yearTo,
}: {
  listId: string;
  directorNames: string[];
  yearFrom: number | null;
  yearTo: number | null;
}) {
  const { movies, hasMore } = await getMovieResults(
    directorNames,
    yearFrom,
    yearTo,
    { limit: 50, offset: 0 },
  );

  return <MovieGrid initialMovies={movies} listId={listId} hasMore={hasMore} />;
}

function MovieSkeleton() {
  return (
    <div className="w-full">
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-6 px-6">
        {Array.from({ length: 10 }).map((_, i) => (
          <div
            key={i}
            className="rounded-xl border bg-card overflow-hidden flex flex-col animate-pulse"
          >
            <div className="aspect-[2/3] bg-muted" />
            <div className="p-4 space-y-3">
              <div className="h-5 bg-muted rounded w-3/4" />
              <div className="h-3 bg-muted rounded w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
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

  if (!list.isPublic && !isOwner) {
    return (
      <div className="container mx-auto max-w-4xl px-6 py-16 text-center">
        <h1 className="font-heading text-3xl font-bold mb-4">Access Denied</h1>
        <p className="text-lg text-muted-foreground">This list is private.</p>
      </div>
    );
  }

  const directors = await appDb.query.listDirectors.findMany({
    where: eq(listDirectors.listId, id),
  });

  const directorNames = directors.map((d) => d.directorName);

  return (
    <div className="py-12">
      <div className="px-6 mb-10">
        <h1 className="font-heading text-4xl font-bold mb-8 tracking-tight text-center">
          {list.name}
        </h1>

        <div className="max-w-xl mx-auto">
          <ListControls
            listId={id}
            directors={directorNames}
            isPublic={list.isPublic}
            yearFrom={list.yearFrom}
            yearTo={list.yearTo}
            readOnly={!isOwner}
          />
        </div>
      </div>

      <Suspense fallback={<MovieSkeleton />}>
        <MovieSection
          listId={id}
          directorNames={directorNames}
          yearFrom={list.yearFrom}
          yearTo={list.yearTo}
        />
      </Suspense>
    </div>
  );
}
