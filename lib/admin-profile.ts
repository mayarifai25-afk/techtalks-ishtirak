// lib/admin-profile.ts
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { requireAdmin } from "@/lib/session";

const { users } = schema;

// One server-side read used by the profile page (no browser round-trip, no empty first paint).
export async function getAdminProfile() {
  const s = await requireAdmin();
  const [me] = await db
    .select({ id: users.id, fullName: users.fullName, email: users.email, phone: users.phone })
    .from(users)
    .where(eq(users.id, s.id));
  return me ?? null;
}