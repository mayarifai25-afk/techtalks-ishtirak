import {
  DuplicateAccountError,
  InvitationDeliveryError,
  InvitationEmailNotConfiguredError,
  provisionStaffAccount,
  provisionWorkerAccount,
} from "@/lib/provision-staff-account";
import { authorizeUserRole } from "@/lib/authorization";
import {
  staffCreationSchema,
  workerCreationSchema,
} from "@/lib/validation";

export async function POST(request: Request) {
  const authorization = await authorizeUserRole(request, "admin");
  if (!authorization.authorized) return authorization.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Invalid request body." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return Response.json({ message: "Invalid worker details." }, { status: 400 });
  }

  const workerInput =
    "password" in body
      ? {
          name: "name" in body ? body.name : undefined,
          email: "email" in body ? body.email : undefined,
        }
      : body;
  const workerDetails = workerCreationSchema.safeParse(workerInput);
  if (!workerDetails.success) {
    return Response.json(
      { message: workerDetails.error.issues[0]?.message ?? "Invalid worker details." },
      { status: 400 },
    );
  }

  const staffDetails =
    "password" in body ? staffCreationSchema.safeParse(body) : null;
  if (staffDetails && !staffDetails.success) {
    return Response.json(
      { message: staffDetails.error.issues[0]?.message ?? "Invalid worker details." },
      { status: 400 },
    );
  }

  try {
    const worker =
      staffDetails?.success
        ? await provisionStaffAccount(staffDetails.data, "worker")
        : await provisionWorkerAccount(workerDetails.data);

    return Response.json({ user: worker }, { status: 201 });
  } catch (error) {
    if (error instanceof DuplicateAccountError) {
      return Response.json({ message: error.message }, { status: 409 });
    }
    if (error instanceof InvitationEmailNotConfiguredError) {
      return Response.json({ message: error.message }, { status: 503 });
    }
    if (error instanceof InvitationDeliveryError) {
      return Response.json({ message: error.message }, { status: 502 });
    }

    console.error("Could not provision a worker account.", error);
    return Response.json(
      { message: "The worker account could not be created." },
      { status: 500 },
    );
  }
}
