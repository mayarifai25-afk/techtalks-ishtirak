import { config } from "dotenv";

// Next.js reads .env.local itself; plain scripts (tsx) must load it explicitly.
config({ path: ".env.local" });
config();
