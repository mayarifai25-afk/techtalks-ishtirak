import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";
import * as customerSchema from "./customer-table";
import * as workerSchema from "./worker-table";
import * as meterSchema from "./meter-table";
import * as meterReadingSchema from "./meter-reading-table";
import * as tariffSchema from "./tariff-table";
import * as subscriptionSchema from "./subscription-table";
import * as billSchema from "./bill-table";
import * as paymentSchema from "./payment-table";
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required in .env.local");
}

const sql = neon(connectionString);

const fullSchema = {
  ...schema,
  ...customerSchema,
  ...workerSchema,
  ...meterSchema,
  ...meterReadingSchema,
  ...tariffSchema,
  ...subscriptionSchema,
  ...billSchema,
  ...paymentSchema,
};

export const db = drizzle(sql, { schema: fullSchema });
