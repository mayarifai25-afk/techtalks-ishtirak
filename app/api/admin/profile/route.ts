import { eq } from "drizzle-orm";
import { ApiError, handle, ok, readJson } from "@/lib/api";
import { db, schema } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { requireAdmin } from "@/lib/session";
import { profileUpdateSchema } from "@/lib/validation";

const { users } = schema;
const cols = {
  id: users.id,
  fullName: users.fullName,
  email: users.email,
  phone: users.phone,
  role: users.role,
};

// Admin profile (not in TDD v1.0 yet: added for the Admin Profile page)
export const GET = () =>
  handle(async () => {
    const s = await requireAdmin();
    const [me] = await db.select(cols).from(users).where(eq(users.id, s.id));
    if (!me) throw new ApiError(404, "NOT_FOUND", "Account not found.");
    return ok(me);
  });

export const PATCH = (req: Request) =>
  handle(async () => {
    const s = await requireAdmin();
    const input = profileUpdateSchema.parse(await readJson(req));
    const patch: Partial<typeof users.$inferInsert> = {};
    if (input.fullName !== undefined) patch.fullName = input.fullName;
    if (input.email !== undefined) patch.email = input.email;
    if (input.phone !== undefined) patch.phone = input.phone;
    if (input.newPassword) {
      const [row] = await db
        .select({ hash: users.passwordHash })
        .from(users)
        .where(eq(users.id, s.id));
      if (!row || !(await verifyPassword(input.currentPassword!, row.hash))) {
        throw new ApiError(400, "WRONG_PASSWORD", "The current password is incorrect.");
      }
      patch.passwordHash = await hashPassword(input.newPassword);
    }
    if (Object.keys(patch).length) await db.update(users).set(patch).where(eq(users.id, s.id));
    const [me] = await db.select(cols).from(users).where(eq(users.id, s.id));
    return ok(me);
  });