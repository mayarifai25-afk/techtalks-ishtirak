export const userRoles = ["customer", "worker", "admin"] as const;

export type UserRole = (typeof userRoles)[number];
export const databaseUserRoles = ["CUSTOMER", "WORKER", "ADMIN"] as const;
export type DatabaseUserRole = (typeof databaseUserRoles)[number];

const userRoleToDatabaseRole = {
  customer: "CUSTOMER",
  worker: "WORKER",
  admin: "ADMIN",
} as const satisfies Record<UserRole, DatabaseUserRole>;

const databaseRoleToUserRole = {
  CUSTOMER: "customer",
  WORKER: "worker",
  ADMIN: "admin",
} as const satisfies Record<DatabaseUserRole, UserRole>;

export function mapUserRole(role: UserRole): DatabaseUserRole;
export function mapUserRole(role: DatabaseUserRole): UserRole;
export function mapUserRole(
  role: UserRole | DatabaseUserRole,
): UserRole | DatabaseUserRole {
  if (role in userRoleToDatabaseRole) {
    return userRoleToDatabaseRole[role as UserRole];
  }
  return databaseRoleToUserRole[role as DatabaseUserRole];
}

export function isUserRole(value: unknown): value is UserRole {
  return userRoles.some((role) => role === value);
}

// Every role signs in with email + password. Customers prove their email
// with a one-time code only while registering.
export function allowsPasswordAuthentication(role: UserRole): boolean {
  return userRoles.some((allowed) => allowed === role);
}

export function allowsCustomerOtpAuthentication(role: UserRole): boolean {
  return role === "customer";
}

export function allowsAuthentication(
  role: UserRole,
  accountStatus: string,
  method: "otp" | "password",
): boolean {
  if (accountStatus !== "ACTIVE") return false;
  return method === "otp"
    ? allowsCustomerOtpAuthentication(role)
    : allowsPasswordAuthentication(role);
}

export function isDatabaseUserRole(
  value: unknown,
): value is DatabaseUserRole {
  return databaseUserRoles.some((role) => role === value);
}

export const dashboard_routes = {
  customer: "/customer",
  worker: "/worker",
  admin: "/admin/dashboard",
} as const;