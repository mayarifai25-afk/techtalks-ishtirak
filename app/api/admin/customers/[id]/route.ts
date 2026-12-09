import { db } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/admin/http";
import { getCustomerDetail, updateCustomer } from "@/lib/admin/customers";
import { customerUpdateSchema, idSchema } from "@/lib/admin/validation";

export const GET = adminRoute<{ id: string }>(async (_req, { params }) => getCustomerDetail(db, idSchema.parse(params.id)));

export const PATCH = adminRoute<{ id: string }>(async (req, { params }) =>
  updateCustomer(db, idSchema.parse(params.id), customerUpdateSchema.parse(await readJson(req))),
);
