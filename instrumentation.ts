export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const { ensureAppDbMigrated } = await import("./src/db/app-migrations");
  await ensureAppDbMigrated();
}
