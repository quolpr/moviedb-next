"use server";

import { v4 as uuidv4 } from "uuid";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { appDb } from "@/db/app";
import { lists, listDirectors } from "@/db/app-schema";
import { eq, and, sql } from "drizzle-orm";
import { verifySession, getOptionalSession } from "@/lib/dal";
import { getMovieResults } from "@/lib/queries/movies";
import { enrichMovies } from "@/lib/movie-details";
import { imdbDb, imdbDbInit } from "@/db/imdb";

export async function createList(formData: FormData) {
  const session = await verifySession();
  const name = formData.get("name") as string;

  if (!name?.trim()) return;

  const id = uuidv4();
  await appDb.insert(lists).values({
    id,
    userId: session.userId,
    name: name.trim(),
  });

  redirect(`/list/${id}`);
}

export async function deleteList(formData: FormData) {
  const session = await verifySession();
  const listId = formData.get("listId") as string;

  await appDb
    .delete(lists)
    .where(and(eq(lists.id, listId), eq(lists.userId, session.userId)));

  revalidatePath("/lists");
}

export async function renameList(formData: FormData) {
  const session = await verifySession();
  const listId = formData.get("listId") as string;
  const name = formData.get("name") as string;

  if (!name?.trim()) return;

  await appDb
    .update(lists)
    .set({ name: name.trim() })
    .where(and(eq(lists.id, listId), eq(lists.userId, session.userId)));

  revalidatePath("/lists");
}

export async function updateListSettings(
  listId: string,
  data: {
    isPublic?: boolean;
    yearFrom?: number | null;
    yearTo?: number | null;
  }
) {
  const session = await verifySession();

  await appDb
    .update(lists)
    .set(data)
    .where(and(eq(lists.id, listId), eq(lists.userId, session.userId)));

  revalidatePath(`/list/${listId}`);
}

export async function updateListDirectors(
  listId: string,
  directors: string[]
) {
  const session = await verifySession();

  // Verify ownership
  const list = await appDb.query.lists.findFirst({
    where: and(eq(lists.id, listId), eq(lists.userId, session.userId)),
  });

  if (!list) return;

  // Delete existing directors and insert new ones
  await appDb.delete(listDirectors).where(eq(listDirectors.listId, listId));

  if (directors.length > 0) {
    await appDb.insert(listDirectors).values(
      directors.map((name) => ({
        listId,
        directorName: name,
      }))
    );
  }

  revalidatePath(`/list/${listId}`);
}

export async function searchDirectorSuggestions(query: string) {
  const normalizedQuery = query.trim();

  if (normalizedQuery.length < 2) {
    return [] as string[];
  }

  await imdbDbInit;

  const results = await imdbDb.all<{ name: string }>(
    sql`SELECT DISTINCT f.name FROM people_fts f WHERE f.name MATCH ${normalizedQuery} AND EXISTS (SELECT 1 FROM crew c WHERE c.person_id = f.person_id AND c.category IN ('director', 'writer')) LIMIT 10`,
  );

  return results.map((result) => result.name).filter(Boolean);
}

const MOVIE_PAGE_SIZE = 50;

export async function fetchMoviePage(
  listId: string,
  page: number,
  filters?: {
    directors?: string[];
    yearFrom?: number | null;
    yearTo?: number | null;
  },
) {
  const session = await getOptionalSession();

  const list = await appDb.query.lists.findFirst({
    where: eq(lists.id, listId),
  });

  if (!list) {
    return { movies: [] as never[], hasMore: false };
  }

  if (!list.isPublic && session?.userId !== list.userId) {
    return { movies: [] as never[], hasMore: false };
  }

  const directorNames =
    filters?.directors ??
    (
      await appDb.query.listDirectors.findMany({
        where: eq(listDirectors.listId, listId),
      })
    ).map((d) => d.directorName);

  const result = await getMovieResults(
    directorNames,
    filters?.yearFrom ?? list.yearFrom,
    filters?.yearTo ?? list.yearTo,
    {
      limit: MOVIE_PAGE_SIZE,
      offset: page * MOVIE_PAGE_SIZE,
    },
  );

  return {
    ...result,
    movies: await enrichMovies(result.movies),
  };
}
