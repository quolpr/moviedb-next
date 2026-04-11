import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { decrypt } from "@/lib/session";
import { appDb } from "@/db/app";
import { users } from "@/db/app-schema";
import { asc, eq } from "drizzle-orm";

export type Viewer = {
  userId: string;
  username: string;
  isAdmin: boolean;
};

export const verifySession = cache(async () => {
  const cookie = (await cookies()).get("session")?.value;
  const session = await decrypt(cookie);

  if (!session?.userId) {
    redirect("/login");
  }

  return { userId: session.userId };
});

export async function ensureAdminBootstrap() {
  const existingAdmin = await appDb.query.users.findFirst({
    where: eq(users.isAdmin, true),
    columns: { id: true },
  });

  if (existingAdmin) {
    return;
  }

  const firstUser = await appDb.query.users.findFirst({
    columns: { id: true },
    orderBy: [asc(users.createdAt)],
  });

  if (!firstUser) {
    return;
  }

  await appDb
    .update(users)
    .set({ isAdmin: true })
    .where(eq(users.id, firstUser.id));
}

export const getViewer = cache(async (): Promise<Viewer> => {
  const session = await verifySession();

  const user = await appDb.query.users.findFirst({
    where: eq(users.id, session.userId),
    columns: {
      id: true,
      username: true,
      isAdmin: true,
    },
  });

  if (!user) {
    redirect("/login");
  }

  return {
    userId: user.id,
    username: user.username,
    isAdmin: user.isAdmin,
  };
});

export const getOptionalSession = cache(async () => {
  const cookie = (await cookies()).get("session")?.value;
  const session = await decrypt(cookie);

  if (!session?.userId) {
    return null;
  }

  return { userId: session.userId };
});

export const getOptionalViewer = cache(async (): Promise<Viewer | null> => {
  const session = await getOptionalSession();

  if (!session) {
    return null;
  }

  const user = await appDb.query.users.findFirst({
    where: eq(users.id, session.userId),
    columns: {
      id: true,
      username: true,
      isAdmin: true,
    },
  });

  if (!user) {
    return null;
  }

  return {
    userId: user.id,
    username: user.username,
    isAdmin: user.isAdmin,
  };
});

export async function verifyAdmin() {
  await ensureAdminBootstrap();
  const viewer = await getViewer();

  if (!viewer.isAdmin) {
    redirect("/lists");
  }

  return viewer;
}
