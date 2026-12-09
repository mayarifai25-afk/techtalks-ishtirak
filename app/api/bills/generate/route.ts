import { handle, ok, readJson } from "@/lib/api";
import { generateBillForApprovedReadingById } from "@/lib/billing";
import { requireAdmin } from "@/lib/session";
import { billGenerationSchema } from "@/lib/validation";

export const POST = (request: Request) =>
  handle(async () => {
    await requireAdmin();
    const input = billGenerationSchema.parse(await readJson(request));
    return ok(await generateBillForApprovedReadingById(input.readingId), 201);
  });
