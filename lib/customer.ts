import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { getSql } from "./neon";

// Reads from "customers" (+ the email of the linked row in "users"):
// id, full_name, phone, address, area, registration_date, customer_status, email
export type Customer = {
  id: string;
  fullName: string;
  phone: string;
  email: string | null;
  address: string | null;
  area: string | null;
  registrationDate: string | null;
  customerStatus: string | null;
};

type Row = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  address: string | null;
  area: string | null;
  registration_date: string | null;
  customer_status: string | null;
};

export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? name;

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

// Cached query. updateTag("customer") in the profile action refreshes it.
// It throws on error, so a failed query is never stored in the cache.
async function loadCustomer(demoId: string | null): Promise<Customer | null> {
  "use cache";
  cacheTag("customer");
  cacheLife("minutes");

  const sql = getSql();
  const rows = (await sql`
    SELECT
      c.id,
      c.full_name,
      c.phone,
      u.email,
      c.address,
      c.area,
      to_char(c.registration_date, 'DD Mon YYYY') AS registration_date,
      c.customer_status
    FROM customers c
    LEFT JOIN users u ON u.customer_id = c.id
    WHERE (${demoId}::uuid IS NULL OR c.id = ${demoId}::uuid)
    ORDER BY c.registration_date, c.full_name
    LIMIT 1
  `) as Row[];

  const r = rows[0];
  if (!r) return null;

  return {
    id: r.id,
    fullName: r.full_name,
    phone: r.phone,
    email: r.email,
    address: r.address,
    area: r.area,
    registrationDate: r.registration_date,
    customerStatus: r.customer_status,
  };
}

// TEMPORARY: there is no login yet, so we pick a customer.
// - If DEMO_CUSTOMER_ID is set in .env.local (a customers.id), that customer is used.
// - Otherwise the first customer (oldest registration date, then by name).
// When login exists, read the logged-in user OUTSIDE loadCustomer and pass the id as an argument.
export const getCurrentCustomer = cache(
  async (): Promise<{ customer: Customer | null; error: string | null }> => {
    try {
      const customer = await loadCustomer(process.env.DEMO_CUSTOMER_ID ?? null);
      return { customer, error: null };
    } catch (e) {
      console.error("getCurrentCustomer failed:", e);
      return { customer: null, error: e instanceof Error ? e.message : "Unknown database error" };
    }
  },
);