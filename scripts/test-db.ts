import { config } from "dotenv";
config({ path: ".env.local" });

import { Pool } from "pg";

async function main() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  const res = await pool.query("SELECT version(), now()");
  console.log(res.rows[0]);

  await pool.end();
}

main().catch((err) => {
  console.error("Connection failed:", err.message);
  process.exit(1);
});