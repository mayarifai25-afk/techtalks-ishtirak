import { db } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/admin/http";
import { createTariffVersion, getTariffOverview } from "@/lib/admin/tariffs";
import { tariffCreateSchema } from "@/lib/admin/validation";

export const GET = adminRoute(async () => getTariffOverview(db));

// Creates a NEW tariff version (never edits an old one) and moves active subscriptions to it.
export const POST = adminRoute(async (req, { admin }) =>
  createTariffVersion(db, admin.id, tariffCreateSchema.parse(await readJson(req))),
);
