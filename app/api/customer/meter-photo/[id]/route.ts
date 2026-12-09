import { NextResponse } from "next/server";
import { getSql } from "@/lib/neon";
import { getSessionUser } from "@/lib/session";

// Sends one meter photo, only to the customer who owns the meter.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user?.customerId) return new NextResponse(null, { status: 401 });

  const { id } = await params;
  const sql = getSql();
  const rows = (await sql`
    SELECT mr.photo_data, mr.photo_mime
    FROM meter_readings mr
    JOIN meters m ON m.id = mr.meter_id
    WHERE mr.id::text = ${id} AND m.customer_id = ${user.customerId}::uuid
    LIMIT 1
  `) as { photo_data: Uint8Array | string | null; photo_mime: string | null }[];

  const photo = rows[0]?.photo_data;
  if (!photo) return new NextResponse(null, { status: 404 });

  let mime = rows[0].photo_mime || "image/jpeg";
  let bytes: Buffer;
  if (typeof photo !== "string") {
    bytes = Buffer.from(photo);
  } else if (photo.startsWith("\\x")) {
    bytes = Buffer.from(photo.slice(2), "hex");
  } else {
    const match = photo.match(/^data:([^;]+);base64,(.*)$/);
    if (match) mime = match[1];
    bytes = Buffer.from(match ? match[2] : photo, "base64");
  }

  return new NextResponse(new Uint8Array(bytes), {
    headers: { "content-type": mime, "cache-control": "private, max-age=3600" },
  });
}