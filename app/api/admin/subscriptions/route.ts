import { db } from "@/lib/db";
import { adminRoute, queryOf, readJson } from "@/lib/admin/http";
import { listSubscriptions, startSubscription } from "@/lib/admin/subscriptions";
import { subscriptionListQuery, subscriptionStartSchema } from "@/lib/admin/validation";

export const GET = adminRoute(async (req) => listSubscriptions(db, subscriptionListQuery.parse(queryOf(req))));

export const POST = adminRoute(async (req) => {
  const { meterId } = subscriptionStartSchema.parse(await readJson(req));
  return startSubscription(db, meterId);
});
