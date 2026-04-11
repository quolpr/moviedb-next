import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export function getImdbClient() {
  return createClient({
    url: process.env.IMDB_DB_FILE_NAME!,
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
