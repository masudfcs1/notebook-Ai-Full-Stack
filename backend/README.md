# Enterprise Backend

A production-oriented REST API foundation built with Express, TypeScript, PostgreSQL, and Prisma. It includes secure session rotation, persisted email/reset/OTP challenges, hierarchical role management, strict validation, structured logging, health probes, and graceful shutdown.

## Engineering highlights

- Access and refresh JWTs are issuer/audience/type constrained and use configurable lifetimes.
- Only HMAC digests of refresh tokens and one-time challenges are stored in PostgreSQL.
- Refresh rotation is atomic; replay detection revokes the user's remaining sessions.
- Email verification, password reset, and email OTP challenges expire, are single-use, and enforce OTP attempt limits.
- Production challenge delivery uses a configurable webhook; local development can return the token in the response.
- Account status and roles are checked against PostgreSQL on every protected request.
- Role hierarchy prevents admins from creating or modifying peers, super admins, or themselves through admin endpoints.
- Request bodies are strict and normalized; pagination and sort fields are bounded and allow-listed.
- Account deletion revokes sessions, invalidates challenges, removes profile data, and releases email/username for reuse.
- Profile uploads use server-selected extensions, safe filenames, bounded sizes, and orphan cleanup.
- `/health` provides liveness and `/ready` verifies database readiness.

## Requirements

- Node.js 20+
- PostgreSQL 14+
- npm 9+

## Local setup

```bash
npm ci
copy .env.example .env
npm run prisma:generate
npm run prisma:migrate
npm run seed
npm run dev
```

On macOS/Linux, use `cp .env.example .env`. Set `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` before running the manual seed. Startup seeding is disabled unless `AUTO_SEED_SUPER_ADMIN=true`.

## Configuration

Use [.env.example](.env.example) as the complete configuration reference. Important groups are:

| Group | Variables |
| --- | --- |
| Runtime | `NODE_ENV`, `HOST`, `PORT`, `DATABASE_URL`, `TRUST_PROXY` |
| JWT | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_*_EXPIRES`, `JWT_ISSUER`, `JWT_AUDIENCE` |
| Challenges | `AUTH_TOKEN_SECRET`, `AUTH_TOKEN_DELIVERY`, `AUTH_DELIVERY_WEBHOOK_*`, challenge TTLs |
| Browser | `AUTH_TOKEN_TRANSPORT`, `CORS_ORIGINS`, `COOKIE_*` |
| Protection | `RATE_LIMIT_*`, `BCRYPT_ROUNDS`, `REQUEST_BODY_LIMIT` |
| Operations | `LOG_LEVEL`, `SHUTDOWN_TIMEOUT_MS`, `AUTO_SEED_SUPER_ADMIN` |

Secrets must be independent random values of at least 32 characters. Production validation requires a separate `AUTH_TOKEN_SECRET` and webhook challenge delivery.

`AUTH_TOKEN_TRANSPORT` supports:

- `cookie`: HTTP-only cookies only (default for browsers).
- `body`: tokens in JSON only (mobile/server clients).
- `both`: cookies and JSON tokens.

For cross-origin, same-site cookie deployments, configure exact comma-separated `CORS_ORIGINS`, HTTPS, and the appropriate `COOKIE_DOMAIN`. Truly cross-site clients should use Bearer tokens with `AUTH_TOKEN_TRANSPORT=body`; `SameSite=None` cookies are intentionally rejected because this starter does not implement a CSRF-token protocol.

## Authentication challenge webhook

When `AUTH_TOKEN_DELIVERY=webhook`, the API sends an authenticated JSON `POST` to `AUTH_DELIVERY_WEBHOOK_URL`:

```json
{
  "event": "EMAIL_VERIFICATION",
  "recipient": "person@example.com",
  "token": "raw-token-delivered-once",
  "expiresAt": "2026-09-07T12:00:00.000Z"
}
```

`event` is `EMAIL_VERIFICATION`, `PASSWORD_RESET`, or `OTP`. The notification service is responsible for rendering and sending email/SMS. If configured, `AUTH_DELIVERY_WEBHOOK_SECRET` is sent as a Bearer token. Raw challenge values are never logged or stored by this API.

## API

Base URL: `/api/v1`

| Method | Endpoint | Access |
| --- | --- | --- |
| POST | `/auth/register` | Public |
| POST | `/auth/login` | Public |
| POST | `/auth/refresh-token` | Public with refresh token |
| POST | `/auth/forgot-password` | Public, rate limited |
| POST | `/auth/reset-password` | Public |
| POST | `/auth/verify-email` | Public |
| POST | `/auth/resend-verification` | Public, rate limited |
| POST | `/auth/send-otp` | Public, rate limited |
| POST | `/auth/verify-otp` | Public |
| POST | `/auth/logout` | Authenticated |
| GET/PATCH | `/auth/me`, `/auth/profile` | Authenticated |
| PATCH/DELETE | `/auth/profile-image` | Authenticated |
| POST | `/auth/change-password` | Authenticated |
| DELETE | `/auth/delete-account` | Authenticated |
| GET | `/auth/login-history` | Authenticated |
| GET/POST | `/users` | Manager+ / Admin+ |
| GET/PATCH/DELETE | `/users/:id` | Manager+ / Admin+ / Super admin |
| PATCH | `/users/status` | Admin+ with hierarchy checks |
| PATCH | `/users/role` | Super admin with hierarchy checks |
| GET | `/roles` | Manager+ |

Success responses use `{ "success": true, "message": "...", "data": ..., "meta": ... }`. Errors include a request ID for log correlation.

## Quality and operations

```bash
npm run check                   # format check, lint, tests, build
npm run test                    # Node test runner through tsx
npm run prisma:validate
npm run prisma:migrate:deploy   # production migrations
npm start                       # run compiled dist/server.js
```

The included GitHub Actions workflow runs the same quality gate. The included migration invalidates pre-upgrade refresh sessions because earlier versions stored raw tokens; users sign in once after deployment.

For horizontally scaled production, move rate-limit state to a shared store, move uploads to private object storage with content inspection, and export logs/metrics/traces to your observability platform.
