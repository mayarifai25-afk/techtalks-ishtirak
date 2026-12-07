// app/api/admin/profile/route.ts
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { ApiError, handle, ok, readJson } from "@/lib/api";
import { auth } from "@/lib/auth"; // Better Auth instance (adjust path if different)
import { db, schema } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { getAdminProfile } from "@/lib/admin-profile";
import { profileUpdateSchema } from "@/lib/validation";

const { users } = schema;

export const GET = () =>
  handle(async () => {
    await requireAdmin();
    const me = await getAdminProfile();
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
    if (Object.keys(patch).length) await db.update(users).set(patch).where(eq(users.id, s.id));

    // Login runs through Better Auth, which reads the password from its own account table,
    // so the new password must be written through Better Auth (not users.passwordHash).
    if (input.newPassword) {
      const session = await auth.api.getSession({ headers: await headers() });
      if (!session) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in.");
      const ctx = await auth.$context;
      const hash = await ctx.password.hash(input.newPassword);
      await ctx.internalAdapter.updatePassword(session.user.id, hash);
    }

    const me = await getAdminProfile();
    return ok(me);
  });