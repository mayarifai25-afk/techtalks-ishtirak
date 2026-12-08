import { handle, ok } from "@/lib/api";
import { listBills } from "@/lib/billing";
import { requireAdmin } from "@/lib/session";
import { billingListQuery } from "@/lib/validation";

export const GET = (request: Request) =>
  handle(async () => {
    await requireAdmin();
    const query = billingListQuery.parse(
      Object.fromEntries(new URL(request.url).searchParams.entries()),
    );
    return ok(await listBills(query));
  });
