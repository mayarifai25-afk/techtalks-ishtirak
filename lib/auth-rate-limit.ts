import { createHash } from "node:crypto";
import { APIError } from "better-auth/api";
import { and, like, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { verification } from "@/db/schema";

let lastCleanupAt = 0;

export function getRequestIp(request: Request | undefined): string {
  const forwardedFor = request?.headers.get("x-forwarded-for");
  const forwardedIp = forwardedFor?.split(",")[0]?.trim();
  return forwardedIp || request?.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function enforceAuthRateLimit(
  subject: string,
  maximum: number,
  windowSeconds: number,
): Promise<void> {
  const nowMs = Date.now();
  const now = new Date(nowMs);
  const windowEnd = new Date(nowMs + windowSeconds * 1000);
  const digest = createHash("sha256").update(subject).digest("hex");
  const identifier = `auth-rate-limit:${digest}`;

  if (nowMs - lastCleanupAt > 60 * 60 * 1000) {
    lastCleanupAt = nowMs;
    await db
      .delete(verification)
      .where(
        and(
          like(verification.identifier, "auth-rate-limit:%"),
          lt(verification.expiresAt, now),
        ),
      );
  }

  const [counter] = await db
    .insert(verification)
    .values({
      id: `auth-rate-limit-${digest}`,
      identifier,
      value: "1",
      expiresAt: windowEnd,
    })
    .onConflictDoUpdate({
      target: verification.id,
      set: {
        value: sql`CASE WHEN ${verification.expiresAt} <= ${now} THEN '1' ELSE (${verification.value}::integer + 1)::text END`,
        expiresAt: sql`CASE WHEN ${verification.expiresAt} <= ${now} THEN ${windowEnd} ELSE ${verification.expiresAt} END`,
        updatedAt: now,
      },
    })
    .returning({ value: verification.value });

  if (!counter || Number(counter.value) > maximum) {
    throw APIError.fromStatus("TOO_MANY_REQUESTS", {
      message: "Too many requests. Please try again later.",
    });
  }
}
