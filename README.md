# Ishtirak (اشتراك) - Subscription & Utility Billing Web App

A modern full-stack web application built for managing subscriptions and utility meter billings, featuring automated OCR processing for electricity meter readings.

## Live Demo

* **Website:** https://techtalks-ishtirak.vercel.app

## Features

* Customer registration and login with email OTP, or Google sign-in
* Customers can view their bills, payments and electricity consumption
* Workers record meter readings, with automatic OCR from a photo of the meter
* Workers collect payments in the field
* Admin dashboard to manage workers, customers, tariffs and billing
* English and Arabic interface, with light and dark mode

## Team

* Maya
* Rabab
* Fatime
* Razan
* Mariya

Each member's contributions are tracked through Pull Requests and commits.

## Tech Stack

* **Framework:** Next.js (App Router, TypeScript)
* **UI:** React, Tailwind CSS
* **Database:** PostgreSQL (hosted on Neon) with Drizzle ORM
* **Authentication:** Better Auth (email OTP, email/password, Google)
* **Email:** SMTP (Gmail)
* **OCR:** Google Gemini
* **Deployment:** Vercel

## Prerequisites

* **Node.js** `20.x` or higher
* A **Neon** (PostgreSQL) database
* A Gmail account with an **App Password** (for sending emails)
* A Google Cloud **OAuth client** (for "Continue with Google")

## Getting Started

1. **Clone the repository**
   ```bash
   git clone https://github.com/mayarifai25-afk/techtalks-ishtirak.git
   cd techtalks-ishtirak
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Create your `.env` file**
   Create a file named `.env` in the project root and fill in the variables listed below.
   Never commit `.env` or share real credentials in chats or issues.

4. **Run the development server**
   ```bash
   npm run dev
   ```
   Open http://localhost:3000

## Environment Variables

| Variable | Description |
|---|---|
| `DATABASE_URL` | Neon connection string (pooled) |
| `DATABASE_URL_UNPOOLED` | Neon direct connection string (used for migrations) |
| `BETTER_AUTH_SECRET` | Random secret, 32+ characters |
| `BETTER_AUTH_URL` | Public URL of the site (`http://localhost:3000` locally, the Vercel URL in production, no trailing `/`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth credentials |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Email sending (use a Gmail App Password) |
| `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL` | Meter OCR |

## Authentication

* **Customers** register with a 6-digit email OTP (valid for 10 minutes). Public registration always creates a `customer`; the role is never accepted from the client.
* **Customers** can reset their password with an email OTP.
* **Staff (workers and admins)** sign in at `/staff-login` with email and password, or with Google.
* Google sign-in is for **existing accounts only** (it never creates a new user).

For Google login, add these in Google Cloud Console:

* Authorized JavaScript origin: the site URL
* Authorized redirect URI: `<site URL>/api/auth/callback/google`

## Roles and Staff Accounts

Authenticated Admins can manage workers at `/admin/workers`. Creating a worker calls `POST /api/admin/workers` with only a name and an `@ishtirak.com` email; the server assigns the `worker` role and sends a one-time password setup link. Additional Admin accounts can be created through `POST /api/admin/admins`. Neither endpoint returns passwords or invitation tokens.

`GET /api/admin/dashboard` is Admin-only; `GET /api/me` returns the signed-in user's safe profile and role.

Authentication setup, the one-off first-admin bootstrap, SQL ordering, and the manual verification checklist are documented in [docs/auth-setup.md](./docs/auth-setup.md).

## Database

The schema is managed with Drizzle. Apply migrations with:

```bash
npx drizzle-kit migrate
```

## Deployment (Vercel)

1. Import the GitHub repo into Vercel (Framework: Next.js).
2. Add all environment variables from the table above.
3. Deploy, then set `BETTER_AUTH_URL` to the production URL and **redeploy**.
4. Add the production URL and the callback URL to the Google OAuth client.

## Team Workflow

* Work on a branch (`git checkout -b feature/your-name`) and open a Pull Request into `main`.
* Do not commit `.env` files or secrets.
* Use a separate Neon branch for development, not the production database.
