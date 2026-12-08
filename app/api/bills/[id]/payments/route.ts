import { handle, ok, readJson } from "@/lib/api";
import { getBillPaymentHistory } from "@/lib/billing";
import { requireAdmin } from "@/lib/session";
import { recordCashPayment } from "@/lib/payments";
import { cashPaymentSchema, uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export const GET = (_request: Request, context: RouteContext) =>
  handle(async () => {
    await requireAdmin();
    const id = uuidSchema.parse((await context.params).id);
    return ok(await getBillPaymentHistory(id));
  });

export const POST = (request: Request, context: RouteContext) =>
  handle(async () => {
    const admin = await requireAdmin();
    const id = uuidSchema.parse((await context.params).id);
    const input = cashPaymentSchema.parse(await readJson(request));
    return ok(await recordCashPayment(id, input, admin.id), 201);
  });
