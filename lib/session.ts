import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { ApiError } from "./api";
import { auth } from "./auth";
import { db, schema } from "./db";

export type SessionUser = { id: string; role: "ADMIN" | "WORKER" | "CUSTOMER" };

/**
 * SINGLE SEAM for authentication: reads the Better Auth session (cookie),
 * then loads the account from the database and checks it is active.
 * Every admin API route and page goes through `requireAdmin()`.
 */
async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const [row] = await db
    .select({
      id: schema.users.id,
      role: schema.users.role,
      accountStatus: schema.users.accountStatus,
    })
    .from(schema.users)
    .where(eq(schema.users.id, session.user.id))
    .limit(1);

  if (!row || row.accountStatus !== "ACTIVE") return null;
  return { id: row.id, role: row.role };
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "Please sign in.");
  if (user.role !== "ADMIN") {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to access this resource.");
  }
  return user;
}