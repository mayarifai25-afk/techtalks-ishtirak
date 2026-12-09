import { db } from "@/lib/db";
import { adminRoute } from "@/lib/admin/http";
import { endSubscription } from "@/lib/admin/subscriptions";
import { idSchema } from "@/lib/admin/validation";

// PATCH = end the subscription (the meter stops being billed).
export const PATCH = adminRoute<{ id: string }>(async (_req, { params }) => endSubscription(db, idSchema.parse(params.id)));
