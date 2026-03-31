import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./drizzle-app",
  schema: "./src/db/app-schema.ts",
  dialect: "sqlite",
  dbCredentials: {
    url: "file:dbs/app.db",
  },
});
