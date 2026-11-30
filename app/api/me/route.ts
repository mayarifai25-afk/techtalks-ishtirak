import { getAuthenticatedUser } from "@/lib/authorization";

export async function GET(request: Request) {
  const result = await getAuthenticatedUser(request);
  if (!result.authorized) return result.response;

  return Response.json({
    user: {
      id: result.user.id,
      role: result.user.role,
    },
  });
}
