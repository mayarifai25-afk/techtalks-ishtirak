import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSql } from "@/lib/neon";

async function getUserId() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export async function GET() {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sql = getSql();
  const items = await sql`
    SELECT id, title_en, message_en,
      read_at IS NOT NULL AS is_read,
      to_char(created_at, 'DD Mon YYYY') AS date
    FROM notifications
    WHERE user_id = ${userId}::uuid
    ORDER BY created_at DESC
    LIMIT 20
  `;
  return NextResponse.json({ items });
}

// Marks all of this user's notifications as read.
export async function POST() {
  const userId = await getUserId();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sql = getSql();
  await sql`
    UPDATE notifications SET read_at = now()
    WHERE user_id = ${userId}::uuid AND read_at IS NULL
  `;
  return NextResponse.json({ ok: true });
}