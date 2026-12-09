import { handle, ok } from "@/lib/api";
import { getBillingStats } from "@/lib/billing";
import { requireAdmin } from "@/lib/session";

export const GET = () =>
  handle(async () => {
    await requireAdmin();
    return ok(await getBillingStats());
  });
