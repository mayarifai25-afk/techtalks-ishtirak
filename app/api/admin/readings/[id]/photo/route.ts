import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { getReadingPhoto } from "@/lib/readings";
import { requireAdmin } from "@/lib/session";
import { uuidSchema } from "@/lib/validation";

type RouteContext = { params: Promise<{ id: string }> };

export const GET = (_request: Request, context: RouteContext) =>
  handle(async () => {
    await requireAdmin();
    const id = uuidSchema.parse((await context.params).id);
    const photo = await getReadingPhoto(id);
    const data = Buffer.from(photo.data);
    return new NextResponse(data, {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Length": String(data.byteLength),
        "Content-Type": photo.mime,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
