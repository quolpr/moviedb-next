import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./app-schema";
import { getAppDbFileUrl } from "@/lib/db-paths";

export const appDb = drizzle(getAppDbFileUrl(), { schema });
