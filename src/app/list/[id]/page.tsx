import { notFound } from "next/navigation";
import { appDb } from "@/db/app";
import { lists, listDirectors } from "@/db/app-schema";
import { eq } from "drizzle-orm";
import { getOptionalSession } from "@/lib/dal";
import { getMovieResults } from "@/lib/queries/movies";
import { ListView } from "@/components/list-view";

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

  const { movies, hasMore } = await getMovieResults(
    directorNames,
    list.yearFrom,
    list.yearTo,
    { limit: 50, offset: 0 },
  );

  return (
    <div className="py-12">
      <div className="px-6 mb-10">
        <h1 className="font-heading text-4xl font-bold mb-8 tracking-tight text-center">
          {list.name}
        </h1>
      </div>

      <ListView
        listId={id}
        directors={directorNames}
        isPublic={list.isPublic}
        yearFrom={list.yearFrom}
        yearTo={list.yearTo}
        readOnly={!isOwner}
        initialMovies={movies}
        initialHasMore={hasMore}
      />
    </div>
  );
}
