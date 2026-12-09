import { handle, ok } from "@/lib/api";
import { listBillGenerationOptions } from "@/lib/billing";
import { requireAdmin } from "@/lib/session";

export const GET = () =>
  handle(async () => {
    await requireAdmin();
    return ok(await listBillGenerationOptions());
  });
