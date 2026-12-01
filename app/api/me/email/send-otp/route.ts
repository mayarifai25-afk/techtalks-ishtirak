import { randomInt, randomUUID } from "node:crypto";
import { isAPIError } from "better-auth/api";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { verification, users } from "@/db/schema";
import { sendVerificationOtpEmail } from "@/lib/email";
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
  if (!body || typeof body !== "object" || !("email" in body)) {
    return Response.json({ message: "Invalid email address." }, { status: 400 });
  }

  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!z.email().safeParse(email).success) {
    return Response.json({ message: "Invalid email address." }, { status: 400 });
  }

  try {
    await enforceAuthRateLimit(`ip:customer-email:${getRequestIp(request)}`, 3, 60);
    await enforceAuthRateLimit(`customer-email:${email}`, 3, 60);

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

    const otp = randomInt(0, 1_000_000).toString().padStart(6, "0");
    const identifier = `customer-email-link:${authorization.user.id}:${email}`;
    const now = new Date();
    await db.batch([
      db
        .delete(verification)
        .where(eq(verification.identifier, identifier)),
      db.insert(verification).values({
        id: randomUUID(),
        identifier,
        value: otp,
        expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
        createdAt: now,
        updatedAt: now,
      }),
    ]);

    try {
      await sendVerificationOtpEmail(email, otp, "email-verification");
    } catch (error) {
      await db
        .delete(verification)
        .where(eq(verification.identifier, identifier));
      throw error;
    }
    return Response.json({ message: "A verification code was sent." });
  } catch (error) {
    if (isAPIError(error)) {
      return Response.json(
        { message: error.message },
        { status: error.statusCode },
      );
    }
    console.error("Could not send a customer email verification code.", error);
    return Response.json(
      { message: "The verification code could not be sent." },
      { status: 502 },
    );
  }
}
