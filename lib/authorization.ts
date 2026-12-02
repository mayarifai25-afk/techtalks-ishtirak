import { auth } from "@/lib/auth";
import { db } from "@/db";
import { users } from "@/db/schema";
import {
  isDatabaseUserRole,
  mapUserRole,
  type UserRole,
} from "@/lib/roles";
import { eq } from "drizzle-orm";

export async function getAuthenticatedUser(request: Request) {
  const session = await auth.api.getSession({ headers: request.headers });

  if (!session) {
    return {
      authorized: false as const,
      response: Response.json(
        { message: "Authentication required." },
        { status: 401 },
      ),
    };
  }

  const [currentUser] = await db
    .select({
      id: users.id,
      name: users.fullName,
      email: users.email,
      role: users.role,
      accountStatus: users.accountStatus,
    })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1);

  if (
    !currentUser ||
    currentUser.accountStatus !== "ACTIVE" ||
    !isDatabaseUserRole(currentUser.role)
  ) {
    return {
      authorized: false as const,
      response: Response.json(
        { message: "Authentication required." },
        { status: 401 },
      ),
    };
  }

  return {
    authorized: true as const,
    user: {
      id: currentUser.id,
      name: currentUser.name,
      email: currentUser.email,
      role: mapUserRole(currentUser.role),
    },
  };
}

export async function authorizeUserRole(
  request: Request,
  requiredRole: UserRole,
) {
  const result = await getAuthenticatedUser(request);
  if (!result.authorized) return result;

  if (result.user.role !== requiredRole) {
    return {
      authorized: false as const,
      response: Response.json(
        { message: "You are not authorized to access this resource." },
        { status: 403 },
      ),
    };
  }

  return result;
}
