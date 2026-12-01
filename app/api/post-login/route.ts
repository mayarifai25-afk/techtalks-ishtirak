import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { dashboard_routes, isUserRole } from "@/lib/roles";

// Google sends the user here after a successful sign-in.
// We read the role from the session and redirect to the matching dashboard.
export async function GET(request: Request) {
  const base = process.env.BETTER_AUTH_URL ?? request.url;
  const session = await auth.api.getSession({ headers: await headers() });
  const role = session?.user.role;

  if (!session || !isUserRole(role)) {
    return NextResponse.redirect(new URL("/login?error=google_failed", base));
  }

  return NextResponse.redirect(new URL(dashboard_routes[role], base));
}