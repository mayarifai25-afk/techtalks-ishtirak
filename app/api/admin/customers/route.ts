import { db } from "@/lib/db";
import { adminRoute, queryOf, readJson } from "@/lib/admin/http";
import { createCustomer, listCustomers } from "@/lib/admin/customers";
import { customerCreateSchema, customerListQuery } from "@/lib/admin/validation";

export const GET = adminRoute(async (req) => listCustomers(db, customerListQuery.parse(queryOf(req))));

export const POST = adminRoute(async (req) => createCustomer(db, customerCreateSchema.parse(await readJson(req))));
