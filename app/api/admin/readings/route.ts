import { handle, ok, readFormData } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import {
  readingCreateSchema,
  readingListQuery,
  readingPhotoSchema,
} from "@/lib/validation";
import { createReading, listReadings } from "@/lib/readings";

export const GET = (request: Request) =>
  handle(async () => {
    await requireAdmin();
    const query = readingListQuery.parse(
      Object.fromEntries(new URL(request.url).searchParams.entries()),
    );
    return ok(await listReadings(query));
  });

export const POST = (request: Request) =>
  handle(async () => {
    const admin = await requireAdmin();
    const formData = await readFormData(request);
    const input = readingCreateSchema.parse({
      meterId: formData.get("meterId"),
      readingDate: formData.get("readingDate"),
      readingValue: formData.get("readingValue"),
    });
    const photo = readingPhotoSchema.parse({
      photo: formData.get("photo"),
    }).photo;
    const created = await createReading(
      {
        ...input,
        photoData: new Uint8Array(await photo.arrayBuffer()),
        photoMime: photo.type,
      },
      admin.id,
    );
    return ok(created, 201);
  });
