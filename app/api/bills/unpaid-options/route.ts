import { handle, ok } from "@/lib/api";
import { listUnpaidBillOptions } from "@/lib/billing";
import { requireAdmin } from "@/lib/session";
import { unpaidBillOptionsQuery } from "@/lib/validation";

export const GET = (request: Request) =>
  handle(async () => {
    await requireAdmin();
    const query = unpaidBillOptionsQuery.parse(
      Object.fromEntries(new URL(request.url).searchParams.entries()),
    );
    return ok(await listUnpaidBillOptions(query.search));
  });
