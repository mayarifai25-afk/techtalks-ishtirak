import { db } from "@/lib/db";
import { adminRoute, queryOf } from "@/lib/admin/http";
import { buildReport } from "@/lib/admin/reports";
import { reportQuery } from "@/lib/admin/validation";

export const GET = adminRoute(async (req) => {
  const { from, to } = reportQuery.parse(queryOf(req));
  return buildReport(db, from, to);
});
