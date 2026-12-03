import { handle, ok, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import { workerCreateSchema, workerListQuery } from "@/lib/validation";
import { createWorker, listWorkers } from "@/lib/workers";

// export const dynamic = "force-dynamic";

// API-19: search and list workers (Admin only)
export const GET = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const params = Object.fromEntries(new URL(req.url).searchParams);
    return ok(await listWorkers(workerListQuery.parse(params)));
  });

// API-18: create a worker account (Admin only)
export const POST = (req: Request) =>
  handle(async () => {
    await requireAdmin();
    const body = workerCreateSchema.parse(await readJson(req));
    return ok(await createWorker(body), 201);
  });
