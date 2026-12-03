import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { account } from "@/db/schema";
import { auth } from "@/lib/auth";
import { passwordSchema } from "@/lib/validation";

// Called right after a customer proves their email with the one-time code.
// It adds the password the customer chose on the register form.
export async function POST(request: Request) {
  const requestHeaders = await headers();
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session || session.user.role !== "customer") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    password?: unknown;
  } | null;
  const parsed = passwordSchema.safeParse(body?.password);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid password" }, { status: 400 });
  }

  const [existing] = await db
    .select({ id: account.id })
    .from(account)
    .where(
      and(
        eq(account.userId, session.user.id),
        eq(account.providerId, "credential"),
      ),
    )
    .limit(1);
  if (existing) {
    return NextResponse.json({ error: "Account exists" }, { status: 409 });
  }

  try {
    await auth.api.setPassword({
      body: { newPassword: parsed.data },
      headers: requestHeaders,
    });
  } catch (error) {
    console.error("Could not set the customer password.", error);
    return NextResponse.json({ error: "Unable to save" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}