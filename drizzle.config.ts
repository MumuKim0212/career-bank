import { defineConfig } from "drizzle-kit";

// generate needs no DB; migrate needs DATABASE_URL from .env.local or the shell.
try {
  process.loadEnvFile(".env.local");
} catch {}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
