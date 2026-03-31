"use server";

import { v4 as uuidv4 } from "uuid";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { appDb } from "@/db/app";
import { lists, listDirectors } from "@/db/app-schema";
import { eq, and } from "drizzle-orm";
import { verifySession, getOptionalSession } from "@/lib/dal";
import { getMovieResults } from "@/lib/queries/movies";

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

export async function searchMovies(
  directors: string[],
  yearFrom: number | null,
  yearTo: number | null,
) {
  return getMovieResults(directors, yearFrom, yearTo, {
    limit: MOVIE_PAGE_SIZE,
    offset: 0,
  });
}

const MOVIE_PAGE_SIZE = 50;

export async function fetchMoviePage(listId: string, page: number) {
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

  const directors = await appDb.query.listDirectors.findMany({
    where: eq(listDirectors.listId, listId),
  });

  const directorNames = directors.map((d) => d.directorName);

  return getMovieResults(directorNames, list.yearFrom, list.yearTo, {
    limit: MOVIE_PAGE_SIZE,
    offset: page * MOVIE_PAGE_SIZE,
  });
}
