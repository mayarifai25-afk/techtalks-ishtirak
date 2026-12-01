# Authentication setup

## How the flows work

- Customers register and sign in with one identifier: an email OTP or a
  Lebanese phone OTP sent through WhatsApp. Registration also collects a
  2-100 character name and 5-255 character service address. Login does not ask
  for either field.
- First OTP verification inserts the customer row and its linked user row in a
  single Neon HTTP `db.batch`. The `users.customer_id` link is assigned by the
  server; clients cannot choose the role, customer ID, or account status.
- Workers and admins use email and password. Public password signup is
  disabled. Admin-created worker provisioning inserts the user and worker rows
  in one batch; admins do not get a workers row.
- Staff invitations use a random single-use token with a one-hour expiry. The
  token is SHA-256 hashed in storage. The password-setup handler returns the
  same generic error for invalid, expired, or already-used links.
- Deactivated accounts cannot authenticate. Customers cannot use passwords,
  and staff cannot use OTP. OTP send and password login endpoints are rate
  limited.
- OTP values are logged only when `NODE_ENV` is exactly `development`.

## Database placeholders

- An email-only customer stores `no-phone:<userId>` in both `users.phone` and
  `customers.phone` so the non-null unique phone columns remain satisfied.
- A phone-only customer stores SQL `NULL` in `users.email`; the temporary
  Better Auth signup email is never persisted.
- `users.password_hash` stores the constant `!otp-only`. Actual password hashes
  belong in Better Auth's `account` table.
- Customer `customer_id` is non-null and links to the inserted customer row.
  Worker and admin `customer_id` values are null.

## Environment variables

Set these variable names in the local/deployment environment; do not commit
values:

```text
DATABASE_URL
BETTER_AUTH_SECRET
BETTER_AUTH_URL
RESEND_API_KEY
RESEND_FROM_EMAIL
WA_PHONE_ID
WA_TOKEN
```

WhatsApp delivery also requires the approved `otp_code` authentication
template. Resend requires a verified sender.

## Bootstrap the first admin

The script is manual and is never run by install, build, or startup commands.
It accepts an email, verifies that it matches an active `ADMIN` row with no
credential account, writes a one-hour single-use invitation record, and prints
only the set-password URL. It does not create or alter the admin user row and
does not print a password or configuration secret.

Run locally with database and Better Auth environment variables loaded:

```powershell
npm run bootstrap:admin -- admin@example.com
```

Treat the printed URL like a password: share it only with the intended admin,
use it once, and do not save it in logs or tickets. Other existing staff can
receive links through the admin-only `POST /api/admin/staff-invitations`
endpoint.

## SQL order (review and run manually)

No SQL is run by application setup or tests. Apply this review-only sequence
yourself, on the intended development database:

1. Run [0002_auth-users-uuid.sql](../drizzle/0002_auth-users-uuid.sql) once as
   one transaction: `BEGIN;`, the file contents, then `COMMIT;`. It only
   changes `account`, `session`, and `users`, preserves account/session rows,
   and aborts if an ID cannot be safely preserved as a reference to `users`.
   If it aborts, resolve those references before retrying; it does not delete
   rows.
2. Test the site using the checklist below.
3. Run only the read-only foreign-key check in
   [cleanup-drop-legacy-user.sql](../drizzle/cleanup-drop-legacy-user.sql).
   Confirm it returns zero rows.
4. Only after the check is empty and the site is verified, manually run the
   commented `DROP TABLE "user";` statement in that file. Do not drop any other
   table.

The drop is intentionally commented out. Do not use `CASCADE`.

## Manual test checklist

- Register an email-only customer; verify email OTP creates one customer row
  and one users row with matching `customer_id`, normalized email, and a unique
  `no-phone:<userId>` phone placeholder.
- Register a phone-only customer; verify WhatsApp OTP creates linked rows,
  stores the canonical `+961` number, and leaves email null.
- Sign in again by each identifier; verify the existing user ID is reused.
- Try registration with neither identifier, an invalid identifier, or invalid
  name/address; verify it is rejected.
- Create a worker through the admin flow; verify the user and workers rows are
  linked and created together. Verify failed creation leaves no partial
  worker/user/auth records. Create an admin through the server provisioning
  path and verify it has no workers row.
- Bootstrap the first active admin using the command above, set a password,
  then sign in. Use the admin invitation endpoint for other staff rows with no
  credential account.
- Confirm customers are denied email/password login, workers/admins are denied
  OTP, and deactivated users are denied both login methods.
- Submit an invitation link once, then retry it; verify the retry and expired
  or invalid links return the same generic error.
- Request OTPs repeatedly from the same IP and identifier and attempt repeated
  password logins; verify the configured rate limits apply.
