import { db } from "@/lib/db";
import { adminRoute, queryOf, readJson } from "@/lib/admin/http";
import { listMeters, registerMeter } from "@/lib/admin/meters";
import { meterCreateSchema, meterListQuery } from "@/lib/admin/validation";

export const GET = adminRoute(async (req) => listMeters(db, meterListQuery.parse(queryOf(req))));

export const POST = adminRoute(async (req, { admin }) => {
  const id = await registerMeter(db, admin.id, meterCreateSchema.parse(await readJson(req)));
  return { id };
});
