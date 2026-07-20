import { eq } from "drizzle-orm";
import { appDb } from "@/db/app";
import { users } from "@/db/app-schema";
import { ensureAdminBootstrap, getOptionalSession } from "@/lib/dal";
import {
  getProxySettings,
  updateProxySettings,
} from "@/lib/proxy-settings";

async function requireAdmin() {
  await ensureAdminBootstrap();
  const session = await getOptionalSession();

  if (!session) {
    return { error: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  const user = await appDb.query.users.findFirst({
    where: eq(users.id, session.userId),
    columns: {
      isAdmin: true,
    },
  });

  if (!user?.isAdmin) {
    return { error: Response.json({ error: "Forbidden" }, { status: 403 }) };
  }

  return {};
}

export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return auth.error;
  }

  return Response.json(await getProxySettings());
}

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) {
    return auth.error;
  }

  try {
    const body = (await request.json()) as {
      enabled?: unknown;
      proxyUrl?: unknown;
    };

    if (typeof body.enabled !== "boolean") {
      return Response.json(
        { error: "The enabled field must be a boolean." },
        { status: 400 },
      );
    }

    if (
      body.proxyUrl !== undefined &&
      body.proxyUrl !== null &&
      typeof body.proxyUrl !== "string"
    ) {
      return Response.json(
        { error: "The proxy URL must be a string or null." },
        { status: 400 },
      );
    }

    return Response.json(
      await updateProxySettings({
        enabled: body.enabled,
        proxyUrl: body.proxyUrl as string | null | undefined,
      }),
    );
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to save proxy settings.",
      },
      { status: 400 },
    );
  }
}
