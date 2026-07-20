import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";
import { getImdbDbFileUrl } from "@/lib/db-paths";

export function getImdbClient() {
  return createClient({
    url: getImdbDbFileUrl(),
  });
}

export function getImdbDb() {
  const client = getImdbClient();
  return drizzle({
    client,
    schema,
    logger: true,
  });
}
