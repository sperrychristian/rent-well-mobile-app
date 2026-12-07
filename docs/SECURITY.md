# Backend security, in place of Firebase rules

Rent Well's real mode doesn't use Firebase, so there are no `database.rules.json` rules to point at. Every rule lives in the Express API instead (`rent-well-api`, a sibling repo), and the phone only talks to it with a Bearer token. This page lists what the API enforces and where in its code. I only included things I could find in the code. File paths are relative to `rent-well-api/`.

## 1. Sign in and tokens

- **Access tokens are short JWTs.** They're signed with HS256 and last 15 minutes (`src/config.js`, `access_token_ttl_seconds: 15 * 60`). Verification pins the algorithm, issuer (`rent-well-api`), and audience (`rent-well-app`), so a token made for something else, or one claiming `alg: none`, fails (`src/lib/tokens.js`).
- **Only real access tokens count.** A token with a `purpose` claim, like the short social sign-up token, is turned away. So is one whose role isn't `owner` or `tenant`.
- **Refresh tokens are random and stored hashed.** Each one is 48 random bytes. The database keeps only its SHA-256 (`hashToken`), so a leaked table can't be replayed. They last 30 days (`refresh_token_ttl_days: 30`).
- **Refresh tokens rotate and work exactly once** (`src/modules/auth/sessionService.js`).
  - A refresh revokes the old token and issues a new pair.
  - The row is locked with `SELECT ... FOR UPDATE`, so two refreshes racing with the same token can't both win.
  - If a used token shows up again, the server treats it as stolen and revokes every session for that user. The caller gets the same generic error as a made-up token.
- **Log out** revokes the refresh token. An access token already out there simply runs out within 15 minutes.
- **Changing the password** revokes every other device's refresh tokens in the same transaction as the new hash (`src/modules/auth/authService.js`).
- **Secret rotation.** `JWT_ACCESS_SECRET_PREVIOUS` lets old tokens verify during a rotation, while new tokens are always signed with the current secret.
- **Production won't start with a placeholder secret.** With `NODE_ENV=production`, the config refuses known dev secrets and anything that reads like a placeholder (`src/config.js`).

## 2. Passwords

- Passwords are hashed with bcrypt, 12 rounds by default (`BCRYPT_ROUNDS`, `src/lib/passwords.js`). New passwords need at least 10 characters (`password_min_length: 10`).
- **Login never reveals who has an account.** A wrong email, a wrong password, and a Google or Apple only account all get the same 401.
- When the email doesn't exist, the server still runs one bcrypt compare against a dummy hash (`burnPasswordCheck`), so response timing can't be used to probe emails either.
- A wrong current password on "change password" is a 403, not a 401, so the app doesn't mistake it for an expired token.

## 3. Route auth and role checks

- **`requireAuth`** (`src/middleware/requireAuth.js`) reads `Authorization: Bearer <token>`, verifies it, and sets `req.auth = { user_id, role }`.
  - No token gives a 401.
  - A bad or expired token gives 401 `TOKEN_INVALID`, which is what the app's one-time refresh listens for.
- **`requireRole('owner')`** (or `'tenant'`) gives a 403 when the role doesn't match. It's used in 13 route files, for example properties, invites, tenants, tenancies, charges, payments, leases, expenses, reports, reminders, and Stripe.
- **Routes without a token** are only health, the legal pages, the Stripe return pages, the Stripe webhooks, and the sign in and sign up routes themselves.
- **The socket needs a token too.** Socket.IO runs the same `verifyAccessToken` in an `io.use` handshake check (`src/realtime/socketServer.js`).
- **Stripe webhooks are checked by signature, not by token.** The router is mounted before `express.json` so the signature is checked over the raw bytes. A bad signature means nothing else runs (`src/modules/webhooks/stripeWebhookRoutes.js`).

## 4. Data scoping (who can see what)

Firebase rules would say "only the owner can read this path." The API does the same thing in every SQL query.

- **Properties.** Every query has `owner_id` in the WHERE (`src/modules/properties/propertyService.js`).
- **Work orders and conversations.** The "can I see this?" rule is `(w.owner_id = $1 OR w.tenant_user_id = $1)` (`src/modules/workOrders/workOrderQueries.js`).
  - An order that isn't yours comes back as 404, the same as one that doesn't exist, so ids can't be probed.
- **Owner-only fields are stripped.** `contractor` and `estimate` are removed from everything a tenant gets, both HTTP responses and socket events (`viewFor`).
- **The server fills in where a tenant's request goes.** A tenant's new work order always lands on their own active tenancy. The property, unit, owner, and name come from the database, never from the request (`workOrderCreateService.js`).
- **Former tenants are read-only.** A tenant with no active tenancy gets a 403 when they try to create anything.
- **Linked tenants have to really live there.** When an owner links a tenant to a work order, the same query checks that the tenant lives at one of that owner's properties.
- **Tests.** The API's suite has an authorization test file per area: `authorization.test.js`, `workOrderAuthorization.test.js`, `ledgerAuthorization.test.js`, `expenseLeaseAuthorization.test.js`, and `tenantManagementAuthorization.test.js`, plus `workOrderOwnerFields.test.js`.

## 5. Input validation

- **Routes use zod schemas** (64 `validate(...)` calls across the route files). `validate({ body, query, params })` (`src/middleware/validate.js`) parses the request.
  - Any problem gives a 400 `VALIDATION_ERROR` listing each field.
  - Handlers only read the cleaned values on `req.valid`.
- **JSON bodies are capped at 100 KB** (`express.json({ limit: '100kb' })` in `src/app.js`).
- **`helmet()`** sets the security headers, and **CORS** only allows the configured origins.
- **SQL uses `$1` style parameters.** A search for request values pasted into a query string found none.

## 6. Rate limits

- **One limiter covers the whole `/auth` router, keyed by IP** (`src/middleware/rateLimits.js`). The default is 30 requests per 15 minutes (`AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`).
- **The same limiter covers the sensitive `/me` routes:** the password change, linked sign-in methods, and notification settings.
- **Going over gives 429 `RATE_LIMITED`.**
- **Counts are shared through Redis when it's set up,** so two servers can't each allow the full limit. Without Redis, the counts stay in memory.

## 7. Uploads (photos)

- **Upload URLs are presigned and short-lived.** The phone asks for one, then uploads straight to storage. Upload and download links both last 5 minutes.
  - The declared size is capped at 10 MB by default (`MAX_UPLOAD_BYTES`).
  - With S3, the signed `ContentLength` makes S3 reject a file of any other size (`src/storage/s3Driver.js`).
- **Images only.** Only JPEG, PNG, WebP, and HEIC are accepted. The file extension comes from the server's own map, never from the client (`src/modules/uploads/uploadKeys.js`).
- **Keys include the uploader's user id** (`attachments/<user id>/<random uuid>.<ext>`). The strict pattern also blocks path traversal.
- **Attaching checks the actual bytes** (`assertOwnUploadedKeys` in `attachmentCheck.js`). When a photo is attached to a message, work order, payment, or expense, the server checks that:
  1. the key belongs to the caller, so nobody can attach someone else's file and then read it,
  2. the file was really uploaded, and
  3. its first 12 bytes really are one of the four image types.
- That third check is what caught the Android bug where the phone uploaded the 14-byte text "File not found" as a .jpg.

## 8. Other stored secrets

- **Apple refresh tokens are encrypted in the database** with AES-256-GCM (`src/lib/encryption.js`).

## 9. On the phone

- **The session is stored in SecureStore** (Keychain on iOS, Keystore on Android) with `AFTER_FIRST_UNLOCK` (`util/sessionStorage.js`). It only falls back to AsyncStorage where SecureStore doesn't exist, which is the web render and Jest. Nothing logs the session.
- **Tokens refresh before they run out.** The app refreshes when a token has 60 seconds or less left (`refresh_margin_ms` in `util/authToken.js`).
  - A 401 gets exactly one shared refresh and one retry, so there's never a loop (`util/api.js`).
  - A refresh the server turns down signs the person out.
- **Release builds require `https://`** for the API URL (`constants/config.js`).
- **Optional Face ID or Touch ID lock** (`features/security/`) covers the app on a launch that restores the session, and after more than 60 seconds in the background.
- **Crash reports are scrubbed.** Fields named like token, password, email, name, phone, or address are blanked out before a report leaves the phone, and Sentry only runs when a DSN is set (`util/crashReporting.js`).
- **Demo mode never touches the network** and saves nothing.
- **Secrets stay out of git.** `.env` is git ignored, and only `.env.example` with placeholders is committed.
