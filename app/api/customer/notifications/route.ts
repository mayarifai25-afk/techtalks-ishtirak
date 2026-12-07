
import { NextResponse } from "next/server";
import { headers, cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { getSql } from "@/lib/neon";


async function getActiveCustomerUser() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user?.id) return null;

  const sql = getSql();

  const rows = await sql`
    SELECT id
    FROM users
    WHERE id = ${session.user.id}::uuid
      AND role = 'CUSTOMER'
      AND account_status = 'ACTIVE'
    LIMIT 1
  `;

  return rows[0] ?? null;
}

// GET: Return the current customer's notifications.
export async function GET() {
  try {
    const user = await getActiveCustomerUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 },
      );
    }

    const sql = getSql();
    const cookieStore = await cookies();
    const isArabic = cookieStore.get("ishtirak-locale")?.value === "ar";

    const notifications = await sql`
      SELECT
        id,
        type,
        title_en,
        title_ar,
        message_en,
        message_ar,
        created_at,
        read_at
      FROM notifications
      WHERE user_id = ${user.id}::uuid
      ORDER BY created_at DESC
      LIMIT 30
    `;

    const countRows = await sql`
      SELECT COUNT(*)::int AS unread_count
      FROM notifications
      WHERE user_id = ${user.id}::uuid
        AND read_at IS NULL
    `;

    const result = notifications.map((item) => ({
      id: item.id,
      type: item.type,
      title: isArabic ? item.title_ar : item.title_en,
      message: isArabic ? item.message_ar : item.message_en,
      createdAt: item.created_at,
      readAt: item.read_at,
    }));

    return NextResponse.json({
      notifications: result,
      unreadCount: Number(countRows[0]?.unread_count ?? 0),
    });
  } catch (error) {
    console.error("Could not load notifications:", error);

    return NextResponse.json(
      { error: "Could not load notifications." },
      { status: 500 },
    );
  }
}

// PATCH: Mark one of the current customer's notifications as read.
export async function PATCH(request: Request) {
  try {
    const user = await getActiveCustomerUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 },
      );
    }

    const body = await request.json();
    const id = body?.id;

    if (
      typeof id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
    ) {
      return NextResponse.json(
        { error: "Invalid notification ID." },
        { status: 400 },
      );
    }

    const sql = getSql();

    const updated = await sql`
      UPDATE notifications
      SET read_at = NOW()
      WHERE id = ${id}::uuid
        AND user_id = ${user.id}::uuid
        AND read_at IS NULL
      RETURNING id
    `;

    if (updated.length === 0) {
      return NextResponse.json({
        success: true,
        alreadyReadOrNotFound: true,
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Could not mark notification as read:", error);

    return NextResponse.json(
      { error: "Could not update notification." },
      { status: 500 },
    );
  }
}
