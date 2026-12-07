
import { cache } from "react";
import { cacheLife, cacheTag } from "next/cache";
import { headers } from "next/headers";
import { getSql } from "./db";
import { auth } from "./auth";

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

type CustomerRow = {
  id: string;
  full_name: string;
  phone: string;
  email: string | null;
  address: string | null;
  area: string | null;
  registration_date: string | null;
  customer_status: string | null;
};

type UserRow = {
  customer_id: string | null;
  role: string;
  account_status: string;
};

export const firstName = (name: string) =>
  name.trim().split(/\s+/)[0] ?? name;

export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

async function loadCustomer(customerId: string): Promise<Customer | null> {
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
    WHERE c.id = ${customerId}::uuid
    LIMIT 1
  `) as CustomerRow[];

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

export const getCurrentCustomer = async (): Promise<{
  customer: Customer | null;
  error: string | null;
}> => {
  try {
    const session = await auth.api.getSession({
      headers: await headers(),
    });

    if (!session?.user?.id) {
      return {
        customer: null,
        error: "No active session found.",
      };
    }

    const sql = getSql();

    const rows = (await sql`
      SELECT customer_id, role, account_status
      FROM users
      WHERE id = ${session.user.id}::uuid
      LIMIT 1
    `) as UserRow[];

    const user = rows[0];

    if (
      !user ||
      user.role !== "CUSTOMER" ||
      user.account_status !== "ACTIVE" ||
      !user.customer_id
    ) {
      return {
        customer: null,
        error: "Customer account is not available.",
      };
    }

    const customer = await loadCustomer(user.customer_id);

    if (!customer || customer.customerStatus !== "ACTIVE") {
      return {
        customer: null,
        error: "Customer account is not active.",
      };
    }

    return {
      customer,
      error: null,
    };
  } catch (e) {
    console.error("getCurrentCustomer failed:", e);

    return {
      customer: null,
      error: e instanceof Error ? e.message : "Unknown database error",
    };
  }
};
