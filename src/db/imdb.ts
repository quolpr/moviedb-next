import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export const imdbDb = drizzle(process.env.IMDB_DB_FILE_NAME!, {
  schema: schema,
  logger: true,
});
