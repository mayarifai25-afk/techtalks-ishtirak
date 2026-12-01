import { handle, ok, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import { uuidSchema, workerUpdateSchema } from "@/lib/validation";
import { getWorker, updateWorker } from "@/lib/workers";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

// API-20: one worker (Admin only)
export const GET = (_req: Request, { params }: Ctx) =>
  handle(async () => {
    await requireAdmin();
    return ok(await getWorker(uuidSchema.parse((await params).id)));
  });

// API-21: edit worker data or account status (Admin only).
// There is no DELETE: workers are deactivated, never deleted (TDD BR-05).
export const PATCH = (req: Request, { params }: Ctx) =>
  handle(async () => {
    await requireAdmin();
    const id = uuidSchema.parse((await params).id);
    return ok(await updateWorker(id, workerUpdateSchema.parse(await readJson(req))));
  });
