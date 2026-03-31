import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./app-schema";

export const appDb = drizzle(process.env.APP_DB_FILE_NAME!, { schema });
