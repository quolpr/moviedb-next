import "dotenv/config";
import { defineConfig } from "drizzle-kit";
import { resolve } from "node:path";

export default defineConfig({
  out: "./drizzle-app",
  schema: "./src/db/app-schema.ts",
  dialect: "sqlite",
  dbCredentials: {
    url: process.env.APP_DB_FILE_NAME || `file:${resolve(process.cwd(), process.env.DBS_DIR || "dbs", "app.db")}`,
  },
});
