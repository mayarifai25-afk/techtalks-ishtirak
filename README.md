# Ishtirak (اشتراك) - Subscription & Utility Billing Web App

A modern full-stack web application built for managing subscriptions and utility meter billings, featuring automated OCR processing for electricity meters.

##  Tech Stack
* **Framework:** Next.js (App Router, TypeScript)
* **Styling:** Tailwind CSS
* **Database :** PostgreSQL 


##  Prerequisites & Version Requirements
Before running the project, make sure you have the following installed on your machine:
* **Node.js:** Version `20.x` or higher (Recommended: `v26.x`)

##  Getting Started for Team Members

1. **Clone the repository:**
   `git clone https://github.com/mayarifai25-afk/techtalks-ishtirak.git`
   `cd techtalks-ishtirak`

2. **Install dependencies:**
   `npm install`

3. **Run the development server:**
   `npm run dev`

### Email and phone number authentication

Email signup and login use Better Auth's email/password flow. Email signup is
verified with a 6-digit Better Auth email OTP delivered through Resend; the
code expires in 5 minutes. Lebanese phone login uses the existing account
password and requires the account's phone number. Never commit real credentials.

The authentication schema includes nullable `phone_number` and
`phone_number_verified` columns. Apply the generated Drizzle migration with
`npx drizzle-kit migrate` before deploying this change.

### Roles and staff accounts

Public registration always creates a `customer`; the role is stored in the
existing `user.role` column and is not accepted from the client. Authenticated
Admins can manage workers at `/admin/workers`. Creating a worker calls
`POST /api/admin/workers` with only a name and `@ishtirak.com` email; the
server assigns the `worker` role and sends a one-time password setup link.
Additional Admin accounts can be created through `POST /api/admin/admins`,
which accepts a name, email, and initial password. Neither endpoint returns
passwords or invitation tokens.
`GET /api/admin/dashboard` is Admin-only; `GET /api/me` returns the signed-in
user's safe profile and database role.

Authentication setup, the one-off first-admin bootstrap, SQL ordering, and the
manual auth verification checklist are documented in
[docs/auth-setup.md](./docs/auth-setup.md).
