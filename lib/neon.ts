import { neon } from "@neondatabase/serverless";

// Returns a query function connected to Neon.
// DATABASE_URL lives in .env.local (never commit that file).
export function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is missing. Add it to .env.local and restart npm run dev.");
  }
  return neon(url);
}