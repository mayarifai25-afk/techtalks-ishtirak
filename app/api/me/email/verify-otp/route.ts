import { timingSafeEqual } from "node:crypto";
import { isAPIError } from "better-auth/api";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { users, verification } from "@/db/schema";
import { enforceAuthRateLimit, getRequestIp } from "@/lib/auth-rate-limit";
import { authorizeUserRole } from "@/lib/authorization";

export async function POST(request: Request) {
  const authorization = await authorizeUserRole(request, "customer");
  if (!authorization.authorized) return authorization.response;
  if (authorization.user.email) {
    return Response.json(
      { message: "The email address could not be verified." },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Invalid request body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !("email" in body) || !("otp" in body)) {
    return Response.json({ message: "Invalid verification code." }, { status: 400 });
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const otp = typeof body.otp === "string" ? body.otp : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(otp)) {
    return Response.json({ message: "Invalid verification code." }, { status: 400 });
  }

  try {
    await enforceAuthRateLimit(
      `ip:customer-email-verify:${getRequestIp(request)}`,
      5,
      600,
    );
    await enforceAuthRateLimit(`customer-email-verify:${email}`, 5, 600);

    const identifier = `customer-email-link:${authorization.user.id}:${email}`;
    const [record] = await db
      .select({
        id: verification.id,
        value: verification.value,
      })
      .from(verification)
      .where(
        and(
          eq(verification.identifier, identifier),
          gt(verification.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(verification.createdAt))
      .limit(1);
    if (
      !record ||
      !timingSafeEqual(Buffer.from(record.value), Buffer.from(otp))
    ) {
      return Response.json(
        { message: "The email address could not be verified." },
        { status: 400 },
      );
    }

    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(sql`lower(${users.email}) = ${email}`)
      .limit(1);
    if (existingUser) {
      return Response.json(
        { message: "The email address could not be verified." },
        { status: 400 },
      );
    }

    const [updatedUsers] = await db.batch([
      db
        .update(users)
        .set({
          email,
          emailVerified: true,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(users.id, authorization.user.id),
            isNull(users.email),
          ),
        )
        .returning({ id: users.id }),
      db.delete(verification).where(eq(verification.id, record.id)),
    ]);
    if (!updatedUsers[0]) {
      return Response.json(
        { message: "The email address could not be verified." },
        { status: 400 },
      );
    }

    return Response.json({ message: "Email address verified." });
  } catch (error) {
    if (isAPIError(error)) {
      return Response.json(
        { message: error.message },
        { status: error.statusCode },
      );
    }
    if (isUniqueViolation(error)) {
      return Response.json(
        { message: "The email address could not be verified." },
        { status: 400 },
      );
    }
    console.error("Could not verify a customer email address.", error);
    return Response.json(
      { message: "The email address could not be verified." },
      { status: 500 },
    );
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505"
  );
}
