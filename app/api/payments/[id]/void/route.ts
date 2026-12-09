import { handle, ok, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import { voidCashPayment } from "@/lib/payments";
import { paymentVoidSchema, uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export const POST = (request: Request, context: RouteContext) =>
  handle(async () => {
    const admin = await requireAdmin();
    const id = uuidSchema.parse((await context.params).id);
    const input = paymentVoidSchema.parse(await readJson(request));
    return ok(await voidCashPayment(id, input.reason, admin.id));
  });
