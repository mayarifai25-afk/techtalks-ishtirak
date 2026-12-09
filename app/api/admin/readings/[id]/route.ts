import { handle, ok, readJson } from "@/lib/api";
import { getReadingDetails, reviewReading } from "@/lib/readings";
import { requireAdmin } from "@/lib/session";
import {
  readingReviewSchema,
  uuidSchema,
} from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export const GET = (_request: Request, context: RouteContext) =>
  handle(async () => {
    await requireAdmin();
    const id = uuidSchema.parse((await context.params).id);
    return ok(await getReadingDetails(id));
  });

export const PATCH = (
  request: Request,
  context: RouteContext,
) =>
  handle(async () => {
    const admin = await requireAdmin();
    const id = uuidSchema.parse((await context.params).id);
    const input = readingReviewSchema.parse(await readJson(request));
    return ok(await reviewReading(id, input, admin.id));
  });
