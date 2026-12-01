import { and, eq } from "drizzle-orm";
import { ApiError } from "./api";
import { db, schema } from "./db";

export type SessionUser = { id: string; role: "ADMIN" | "WORKER" | "CUSTOMER" };

/**
 * SINGLE SEAM for authentication. The login (Better Auth) is built by another team member.
 * When it is merged, replace the body of `getSessionUser()` with the real session lookup.
 * Every admin API route and page already goes through `requireAdmin()`.
 *
 * TEMPORARY: with DEV_BYPASS_AUTH=true (development only, never in production) the first
 * active Admin in the database is used so these pages can be built and tested.
 */
async function getSessionUser(): Promise<SessionUser | null> {
  if (process.env.NODE_ENV !== "production" && process.env.DEV_BYPASS_AUTH === "true") {
    const [admin] = await db
      .select({ id: schema.users.id, role: schema.users.role })
      .from(schema.users)
      .where(and(eq(schema.users.role, "ADMIN"), eq(schema.users.accountStatus, "ACTIVE")))
      .limit(1);
    return admin ?? null;
  }
  return null;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in.");
  if (user.role !== "ADMIN") throw new ApiError(403, "FORBIDDEN", "You do not have permission to access this resource.");
  return user;
}
