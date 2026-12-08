import { db } from "@/lib/db";
import { adminRoute } from "@/lib/admin/http";
import { buildOverview } from "@/lib/admin/overview";

export const GET = adminRoute(async () => buildOverview(db));
