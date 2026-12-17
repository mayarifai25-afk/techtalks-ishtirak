import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";

// Response shape follows TDD Section 5.2: { success, data } / { success, error: { code, message } }

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export const ok = <T>(data: T, status = 200) =>
  NextResponse.json({ success: true, data }, { status });

const fail = (status: number, code: string, message: string, fields?: Record<string, string>) =>
  NextResponse.json({ success: false, error: { code, message, ...(fields ? { fields } : {}) } }, { status });

// postgres-js errors may be wrapped by Drizzle (error.cause).
function pgError(e: unknown): { code?: string; constraint?: string } {
  const x = e as { code?: string; constraint_name?: string; cause?: { code?: string; constraint_name?: string } };
  return { code: x?.code ?? x?.cause?.code, constraint: x?.constraint_name ?? x?.cause?.constraint_name };
}

export async function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof ApiError) return fail(e.status, e.code, e.message);
    if (e instanceof ZodError) {
      const fields: Record<string, string> = {};
      for (const issue of e.issues) {
        // Our own codes are UPPER_SNAKE; anything else is a raw Zod message (e.g. field missing).
        const code = /^[A-Z_]+$/.test(issue.message) ? issue.message : /undefined/.test(issue.message) ? "REQUIRED" : "INVALID";
        fields[String(issue.path[0] ?? "_")] ??= code;
      }
      return fail(400, "VALIDATION_ERROR", "Invalid or missing input.", fields);
    }
    const pg = pgError(e);
    if (pg.code === "23505") {
      const c = pg.constraint ?? "";
      if (c.includes("phone")) return fail(409, "PHONE_EXISTS", "This phone number is already used.", { phone: "PHONE_EXISTS" });
      if (c.includes("email")) return fail(409, "EMAIL_EXISTS", "This email is already used.", { email: "EMAIL_EXISTS" });
      return fail(409, "CONFLICT", "This record already exists.");
    }
    console.error("[api] unexpected error:", e instanceof Error ? e.message : e);
    return fail(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
  }
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
}

export async function readFormData(req: Request): Promise<FormData> {
  try {
    return await req.formData();
  } catch {
    throw new ApiError(400, "INVALID_FORM_DATA", "Request body must be valid form data.");
  }
}