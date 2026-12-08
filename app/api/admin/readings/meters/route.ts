import { handle, ok, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import { createMeter } from "@/lib/readings";
import { meterCreateSchema } from "@/lib/validation";

export const POST = (request: Request) =>
  handle(async () => {
    await requireAdmin();
    const input = meterCreateSchema.parse(await readJson(request));
    return ok(await createMeter(input), 201);
  });
