import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { ApiError } from "@/lib/api";
import { requireAdmin, type SessionUser } from "@/lib/session";
import { HttpError } from "./util";

export { HttpError };

type Args<P> = { params: P; admin: SessionUser };

/** Wraps an admin-only route: auth, JSON errors, validation errors. Success => { data }. */
export function adminRoute<P extends Record<string, string> = Record<string, never>>(
  handler: (req: Request, args: Args<P>) => Promise<unknown>,
) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    try {
      let admin: SessionUser;
      try {
        admin = await requireAdmin();
      } catch (e) {
        if (e instanceof ApiError) {
          const status = (e as { status?: unknown }).status;
          throw new HttpError(status === 403 ? 403 : 401, status === 403 ? "FORBIDDEN" : "UNAUTHENTICATED");
        }
        throw e;
      }
      const params = (await ctx.params) ?? ({} as P);
      const data = await handler(req, { params, admin });
      return NextResponse.json({ data });
    } catch (e) {
      unstable_rethrow(e); // let Next.js' own control-flow errors (dynamic rendering, redirects) pass through
      return errorResponse(e);
    }
  };
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) {
    return NextResponse.json({ error: { code: e.code, fields: e.fields } }, { status: e.status });
  }
  if (e instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const i of e.issues) {
      const key = String(i.path[0] ?? "_");
      if (!fields[key]) fields[key] = /^[A-Z_]+$/.test(i.message) ? i.message : "INVALID";
    }
    return NextResponse.json({ error: { code: "VALIDATION", fields } }, { status: 400 });
  }
  console.error("Admin API error", e);
  return NextResponse.json({ error: { code: "SERVER" } }, { status: 500 });
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "INVALID_JSON");
  }
}

export function queryOf(req: Request): Record<string, string> {
  return Object.fromEntries(new URL(req.url).searchParams.entries());
}
