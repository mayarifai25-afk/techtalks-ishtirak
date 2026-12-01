import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

async function main() {
  const emailArgument = process.argv[2]?.trim();
  if (
    !emailArgument ||
    process.argv.length !== 3 ||
    !z.email().safeParse(emailArgument).success
  ) {
    throw new Error("Usage: npm run bootstrap:admin -- <admin-email>");
  }

  const [{ db }, { account, users }, { createStaffPasswordSetupLink }] =
    await Promise.all([
      import("@/db"),
      import("@/db/schema"),
      import("@/lib/staff-password-invitation"),
    ]);

  const email = emailArgument.toLowerCase();
  const [admin] = await db
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        sql`lower(${users.email}) = ${email}`,
        eq(users.role, "ADMIN"),
        eq(users.accountStatus, "ACTIVE"),
      ),
    )
    .limit(1);

  if (!admin) {
    throw new Error("No active admin account matches that email.");
  }

  const [credentialAccount] = await db
    .select({ id: account.id })
    .from(account)
    .where(
      and(
        eq(account.userId, admin.id),
        eq(account.providerId, "credential"),
      ),
    )
    .limit(1);
  if (credentialAccount) {
    throw new Error("That admin already has password credentials.");
  }

  const invitation = await createStaffPasswordSetupLink(admin.id);
  process.stdout.write(`${invitation.url}\n`);
}

main().catch(() => {
  process.stderr.write(
    "Bootstrap link was not created. Verify the admin email and required environment.\n",
  );
  process.exitCode = 1;
});
