import { authorizeUserRole } from "@/lib/authorization";
import {
  CredentialAccountAlreadyExistsError,
  InvitationDeliveryError,
  InvitationEmailNotConfiguredError,
  inviteExistingStaffMemberToSetPassword,
  StaffInvitationNotAvailableError,
} from "@/lib/provision-staff-account";
import { staffInvitationSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const authorization = await authorizeUserRole(request, "admin");
  if (!authorization.authorized) return authorization.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ message: "Invalid request body." }, { status: 400 });
  }

  const validation = staffInvitationSchema.safeParse(body);
  if (!validation.success) {
    return Response.json(
      { message: "Invalid staff invitation details." },
      { status: 400 },
    );
  }

  try {
    const staff = await inviteExistingStaffMemberToSetPassword(
      validation.data.userId,
    );
    return Response.json({ user: staff }, { status: 202 });
  } catch (error) {
    if (error instanceof StaffInvitationNotAvailableError) {
      return Response.json(
        { message: "This staff account cannot receive an invitation." },
        { status: 404 },
      );
    }
    if (error instanceof CredentialAccountAlreadyExistsError) {
      return Response.json(
        { message: "This staff account already has password credentials." },
        { status: 409 },
      );
    }
    if (error instanceof InvitationEmailNotConfiguredError) {
      return Response.json(
        { message: "Password invitations are not configured." },
        { status: 503 },
      );
    }
    if (error instanceof InvitationDeliveryError) {
      return Response.json(
        { message: "The staff invitation could not be delivered." },
        { status: 502 },
      );
    }

    console.error("Could not invite an existing staff account.", error);
    return Response.json(
      { message: "The staff invitation could not be created." },
      { status: 500 },
    );
  }
}
