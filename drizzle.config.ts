import { defineConfig } from "drizzle-kit";

// Drizzle Kit config — used only for local schema management / introspection.
// The actual schema of record is supabase/migrations/0001_init.sql (run in Supabase).
export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL || "",
  },
});
