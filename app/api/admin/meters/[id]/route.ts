import { db } from "@/lib/db";
import { adminRoute, readJson } from "@/lib/admin/http";
import { getMeterDetail, updateMeter } from "@/lib/admin/meters";
import { idSchema, meterUpdateSchema } from "@/lib/admin/validation";

export const GET = adminRoute<{ id: string }>(async (_req, { params }) => getMeterDetail(db, idSchema.parse(params.id)));

export const PATCH = adminRoute<{ id: string }>(async (req, { params, admin }) => {
  const id = idSchema.parse(params.id);
  await updateMeter(db, admin.id, id, meterUpdateSchema.parse(await readJson(req)));
  return getMeterDetail(db, id);
});
