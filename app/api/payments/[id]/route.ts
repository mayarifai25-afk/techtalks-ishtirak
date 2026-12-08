import { handle, ok } from "@/lib/api";
import { getPaymentDetails } from "@/lib/payments";
import { requireAdmin } from "@/lib/session";
import { uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export const GET = (_request: Request, context: RouteContext) =>
  handle(async () => {
    await requireAdmin();
    const id = uuidSchema.parse((await context.params).id);
    return ok(await getPaymentDetails(id));
  });
