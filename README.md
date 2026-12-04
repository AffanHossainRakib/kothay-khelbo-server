# Kothay Khelbo API

"Kothay Khelbo" is Bangla for "Where should we play?". It's a booking marketplace for turfs and courts in Dhaka (Aftabnagar, Rampura, Motijheel, Wari and more).

**The problem:** players book turfs by calling or messaging the owner on Facebook. They can't see which hours are free, double bookings happen, and owners chase cash. Kothay Khelbo shows free hours live, holds the hours while the player pays online with SSLCommerz, and confirms the booking only after the payment is verified. Owners see their schedule and earnings; the platform takes a commission per booking.

This repo is the REST API (Programming Hero assignment B7A6). The web app is [kothay-khelbo](https://github.com/AffanHossainRakib/kothay-khelbo).

| | |
|---|---|
| Live API | https://api.kothaykhelbo.itsaffan.com/api/v1 |
| Web app | https://kothaykhelbo.itsaffan.com |
| API docs (Postman) | https://documenter.getpostman.com/view/45904896/2sBYPwZCWs |
| Demo admin | `admin@kothaykhelbo.demo` / `Admin@1234` |
| Demo owner | `owner@kothaykhelbo.demo` / `Owner@1234` |
| Demo player | `player@kothaykhelbo.demo` / `Player@1234` |

## Features by role
**Player**
- Sign up with email and a one-time code, or with Google. Log in, refresh, log out, forgot/reset/change password, and a profile with a photo.
- Search approved venues by area, sport, price and date with free hours, with pagination and sorting (cached in Redis).
- See each field's free hours for a date, then book 1 to 3 consecutive hours. The hours are held for 10 minutes.
- Pay with SSLCommerz (sandbox), get a confirmation email, and see bookings and payments.
- Cancel: 24 hours or more before the start creates a refund request; later cancellations get no refund. Review a completed booking (1 to 5 stars).

**Owner** (no self sign-up: apply, an admin approves, a temporary password arrives by email)
- Manage venues (photos, facilities, opening hours that may run past midnight) and fields (sport, base and peak price).
- Block hours for maintenance or phone bookings. See bookings for their own venues and mark them played or no-show.
- Overview of today's games, and earnings by month (gross, commission, net).

**Admin**
- Approve or reject owner applications and venues. Create other admins.
- Manage users (search, suspend, change role), areas and sports, and the commission rate.
- Approve or reject refunds. See all payments, audit logs, and the dashboard: revenue, bookings per area and top venues.

## Tech stack
Node.js 24, TypeScript, Express 5, Zod 4, PostgreSQL (Prisma Postgres) with Prisma 7, Redis (Upstash), JWT, bcrypt, Google sign-in (`google-auth-library`), Cloudinary + Multer for images, Nodemailer + EJS for emails, SSLCommerz for payments, `express-rate-limit` with a Redis store, helmet, Biome, and Node's built-in test runner. Deployed on Vercel serverless functions.

## Architecture
```mermaid
flowchart LR
  B[Browser] --> N[Next.js app<br/>Server Components, Server Actions,<br/>/api proxy]
  N -->|Bearer token, x-client-ip + secret| A[Express API on Vercel<br/>routes → controllers → services]
  A --> P[(PostgreSQL<br/>Prisma 7)]
  A --> R[(Redis<br/>OTPs, cache, rate limits)]
  A --> C[Cloudinary<br/>photos]
  A --> M[Gmail SMTP<br/>emails]
  A <-->|init, validate| S[SSLCommerz]
  S -->|success / fail / cancel / IPN| A
  V[Vercel Cron] -->|daily sweep| A
```
Each module in `src/modules/<name>/` has `route` (URL, auth, validation) → `controller` (thin) → `service` (business rules and Prisma) files, plus `validation` (Zod). Every response uses one shape:
- success: `{ success: true, statusCode, message, data, meta? }`
- error: `{ success: false, statusCode, message, errors: [{ path, message }] }` (also for 404, 429 and validation errors)

## Database
15 models in `prisma/schema/` (one file per area), 9 migrations, indexes on every list filter, CHECK constraints in the SQL (rating 1 to 5; a taken hour belongs to a booking or a block, never both).

```mermaid
erDiagram
  User ||--|| Profile : has
  User ||--o{ Venue : owns
  User ||--o{ Booking : books
  User ||--o{ Review : writes
  User ||--o{ AuditLog : "acts in"
  OwnerApplication |o--o| User : "creates on approval"
  OwnerApplication |o--o| Venue : "creates on approval"
  Area ||--o{ Venue : has
  Venue ||--o{ Field : has
  Sport ||--o{ Field : "played on"
  Field ||--o{ Booking : has
  Field ||--o{ SlotBlock : has
  Field ||--o{ OccupiedSlot : "taken hours"
  Booking ||--|{ OccupiedSlot : holds
  SlotBlock ||--|{ OccupiedSlot : holds
  Booking ||--o| Payment : "paid by"
  Booking ||--o| Refund : "may get"
  Booking ||--o| Review : "may get"
  Venue ||--o{ Review : has
```

## Key decisions
- **No double booking, guaranteed by the database.** Every taken hour is one `OccupiedSlot` row with a unique index on `(fieldId, date, hour)`. The booking and its rows are written in one transaction, so if two players try for the same hour at the same moment, Postgres refuses the second insert and that player gets 409. `pnpm test:concurrency` fires 10 bookings at one hour: exactly 1 succeeds.
- **The hold is the booking row.** A `PENDING_PAYMENT` booking with `expiresAt` = now + 10 minutes holds the hours. Vercel has no long-running process, so expired holds are cleared whenever those hours are read or booked, and a daily Vercel Cron sweep (`GET /jobs/sweep`, secret-protected) cleans up the rest.
- **A payment is trusted only after server-side validation.** SSLCommerz's browser redirect and IPN both go through the validation API, which checks status, transaction id, amount and currency. A conditional update makes the second call (redirect vs IPN) a no-op, so there's never a second confirmation or email. A payment that arrives after the hold ended confirms the booking if the hours are still free; otherwise it becomes a refund request.
- **Money is decided on the server.** Prices come from the field (peak from 6 PM and all day Friday/Saturday) and are stored on the booking. Each payment stores amount, commission rate, commission and owner earning, so changing the commission never rewrites the past.
- **Real visitor IPs for rate limits.** The web app calls the API from its server, so every request would share one IP. The Next.js server sends the visitor's IP in `x-client-ip` with a shared secret, and the limiter trusts that header only when the secret matches.
- **Redis is a speed-up, never a dependency.** Venue search is cached with a version key (any venue change bumps it); the admin dashboard is cached for 5 minutes. If Redis fails, requests go to the database.
- **Booking states are explicit.** `PENDING_PAYMENT → CONFIRMED → COMPLETED | NO_SHOW | CANCELLED`, `PENDING_PAYMENT → EXPIRED | CANCELLED`, and `EXPIRED → CONFIRMED` (late payment). Any other move is refused (409).
- **Audit log** for approvals, rejections, role and status changes, cancellations, refund decisions and commission changes.

## Rate limits
| Limit | Applies to |
|---|---|
| 100 per 15 min per visitor (300 with a token) | every `/api/v1` call |
| 5 **failed** per 15 min | login, Google (successful logins don't count) |
| 5 per 15 min | register, OTP, password reset |
| 10 per min per player | `POST /bookings` |
| 5 per min per player | `POST /payments/initiate` |
| 60 per min | `GET /venues` |
| none | SSLCommerz callbacks and the cron sweep (protected by validation and a secret) |

## Run it locally
Needs Node 24, pnpm, a PostgreSQL database (Prisma Postgres works; use the direct `postgres://` URL), Redis, a Gmail app password, Cloudinary, a Google OAuth client id and SSLCommerz sandbox credentials.

```bash
pnpm install
cp .env.example .env        # fill in the values
pnpm db:migrate             # create the tables
pnpm db:seed                # demo accounts, areas, sports, 11 venues, 6 months of history
pnpm dev                    # http://localhost:5000/api/v1
```

To test SSLCommerz's server-to-server IPN locally, run `cloudflared tunnel --url http://localhost:5000` and put the printed URL in `SERVER_URL`.

| Script | What it does |
|---|---|
| `pnpm dev` | watch mode with tsx |
| `pnpm build` / `pnpm start` | `prisma generate` + tsup bundle, then run it |
| `pnpm test` | unit tests (`test/`, Node's test runner) |
| `pnpm test:concurrency` | 10 simultaneous bookings for one hour against a running API |
| `pnpm lint` / `pnpm format` | Biome |
| `pnpm db:migrate` / `pnpm db:seed` | Prisma migrations and seed |

### Environment variables
| Name | Purpose |
|---|---|
| `NODE_ENV`, `PORT` | local only (Vercel sets them itself) |
| `DATABASE_URL` | PostgreSQL connection string |
| `CLIENT_URL` | web app URL (CORS, email links, payment redirects) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | tokens |
| `BCRYPT_SALT_ROUNDS` | password hashing cost |
| `REDIS_URL` | Upstash Redis |
| `SMTP_USER`, `SMTP_PASS`, `CONTACT_INBOX` | Gmail sender and the contact form inbox |
| `GOOGLE_CLIENT_ID` | verifies Google ID tokens |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | photo uploads |
| `SSLCZ_STORE_ID`, `SSLCZ_STORE_PASSWORD`, `SSLCZ_IS_LIVE` | SSLCommerz (sandbox when `false`) |
| `SERVER_URL` | this API's public URL (SSLCommerz callbacks) |
| `INTERNAL_API_SECRET` | shared with the web app; trusts its `x-client-ip` header |
| `CRON_SECRET` | protects `GET /jobs/sweep` |

## Seed data
`pnpm db:seed` is safe to run again. It creates the three demo accounts, 8 Dhaka areas, 4 sports, 11 venues with fields, and about 6 months of past played bookings with paid payments and reviews, so the dashboards have something to show. Those historical payments are marked `gatewayResponse.seeded = true`; every booking made in the app goes through the real SSLCommerz sandbox.

## Future features
Split payment between teammates, recurring weekly bookings, owner subscriptions and automatic payouts, SMS notifications, tournaments and matchmaking, discount codes, and calling the SSLCommerz refund API automatically.

## Credits
Venue photos are from [Unsplash](https://unsplash.com) (free licence), linked by URL.
