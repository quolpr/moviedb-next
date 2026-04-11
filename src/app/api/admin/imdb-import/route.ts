import { appDb } from "@/db/app";
import { users } from "@/db/app-schema";
import { ensureAdminBootstrap, getOptionalSession } from "@/lib/dal";
import {
  getLatestImportSnapshot,
  startImdbImport,
} from "@/lib/imdb-import";
import { eq } from "drizzle-orm";

async function requireAdmin() {
  await ensureAdminBootstrap();
  const session = await getOptionalSession();

  if (!session) {
    return { error: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const user = await appDb.query.users.findFirst({
    where: eq(users.id, session.userId),
    columns: {
      id: true,
      isAdmin: true,
    },
  });

  if (!user?.isAdmin) {
    return { error: Response.json({ error: "Forbidden" }, { status: 403 }) };
  }

  return { userId: user.id };
}

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return auth.error;
  }

  const snapshot = await getLatestImportSnapshot();
  return Response.json(snapshot);
}

export async function POST() {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return auth.error;
  }

  await startImdbImport(auth.userId);
  const snapshot = await getLatestImportSnapshot();
  return Response.json(snapshot, { status: 202 });
}
