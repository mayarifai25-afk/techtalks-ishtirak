import { handle, ok } from "@/lib/api";
import { listPayments } from "@/lib/payments";
import { requireAdmin } from "@/lib/session";
import { paymentListQuery } from "@/lib/validation";

export const GET = (request: Request) =>
  handle(async () => {
    await requireAdmin();
    const query = paymentListQuery.parse(
      Object.fromEntries(new URL(request.url).searchParams.entries()),
    );
    return ok(await listPayments(query));
  });
