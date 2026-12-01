# Build prompt: move real mode to the Express API

This is the spec for the long unattended run, saved here so a resumed session can read it. It is the
original prompt, unchanged except for formatting.

You are working in rent-well-mobile-app (Expo SDK 57, plain JS, branch master). This is one long,
unattended run. Read CLAUDE.md, README.md, docs/data-model.md and docs/project_journal.md first and
follow their conventions.

## GOAL

Move the app's real mode off Firebase (Realtime Database REST and Firebase Auth REST) and onto the
Express API in the sibling repo rent-well-api, deployed on AWS, keeping every improvement made since
the Firebase move. Then add, in real mode only:

1. Sign in with Google and Sign in with Apple next to email login, plus in-app account deletion.
2. Stripe Connect owner onboarding and tenant ACH rent payments.
3. Push notifications with deep links and preferences.
4. EAS release engineering for TestFlight and the App Store.

Demo mode (fully local and offline) must keep working exactly as it does now.

## RULES FOR THE WHOLE RUN

- Work on master. Do not create a branch. Make small commits, one per logical step.
- Do NOT push. I push from my own terminal.
- Never commit .env files or any secret. Client ids and the API base URL are public config and are
  fine in eas.json and .env.example, secrets are not.
- End every commit message with these two lines:
  Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01LZQJXD5xLmys9zzFmUzfM6
- Run npm test, lint and the format check (if the repo has them) before every commit. Everything must
  pass before you move on. Add tests for all new behavior. Keep the map-driven navigation tests green.
- Do not stop to ask me questions. When a choice is reasonable either way, pick the safer, simpler
  option and record it in docs/decisions.md (decision, why, alternative). When something needs a human
  action (Apple Developer portal, Google Cloud, Stripe dashboard, Expo account, a real device), do not
  block: build against the documented contract, and add the exact step to docs/MANUAL_STEPS.md in the
  order I should do it.
- Keep docs/PROGRESS.md updated after every phase. If you run low on context, bring the current phase
  to a green state, commit, write precise resume notes in PROGRESS.md, and stop. Never leave
  half-finished work uncommitted.
- Do not claim device behavior (Face ID, SecureStore, push, sockets, the Stripe browser return, Google
  or Apple sheets, dark mode) is verified. List it for me to test.
- Write docs in plain first person where they are my own notes, no em dashes. Put every command in its
  own fenced code block.

## SOURCES OF TRUTH

- The API contract lives in the sibling repo, rent-well-api: API.md (especially a heading "Mobile app
  contract" if present), src/modules/\*/\*Routes.js and \*Schemas.js. Look in ../rent-well-api first. If
  it is not there, use the contract summary below and say so in the report. If API.md and the summary
  disagree, API.md wins.
- The old Express-era client is in git history, removed in the Milestone 2 merge de07ec8 (pre-merge
  master was 3b4dc69). Recover with git show 3b4dc69:<path>: services/api.js (about 610 lines of
  endpoint functions), apiClient.js, socket.js, push.js, tokenStorage.js, attachmentUrls.js, the
  real-mode providers and tests. Use them as a reference, not a blind copy, because the folder layout
  changed (util/, store/, constants/, features/).

## CONTRACT SUMMARY (used only if API.md is not reachable)

Auth and identity

- POST /auth/login, /auth/register, /auth/refresh, /auth/logout already exist. Money is integer cents,
  JSON is camelCase, access tokens last 15 minutes and refresh tokens 30 days with rotation.
- POST /auth/google { idToken } and POST /auth/apple { identityToken, rawNonce, authorizationCode?,
  fullName?: { givenName, familyName }, email? } return the normal token response, OR { status:
  'needs_profile', provider, signupToken, email, name }, OR 409 ACCOUNT_EXISTS, 401 INVALID_ID_TOKEN,
  501 NOT_CONFIGURED.
- POST /auth/social/complete { signupToken, role, name?, inviteCode? } returns the normal token response.
- GET /me/identities returns { hasPassword, identities: [{ provider, email, isPrivateEmail, createdAt }]
  }. POST /me/identities/google { idToken, currentPassword? }, POST /me/identities/apple {
  identityToken, rawNonce, authorizationCode?, currentPassword? }, DELETE /me/identities/:provider
  (refused if it is the last login method).
- DELETE /me deletes or anonymizes the account, refused with a clear code for owners with active
  tenancies or unsettled payments.

Stripe Connect

- POST /me/stripe/account returns { url }. POST /me/stripe/account/link returns { url }. GET
  /me/stripe/account returns { status: 'not_started' | 'in_progress' | 'restricted' | 'ready',
  chargesEnabled, payoutsEnabled, requirementsDue }. GET /me/stripe/dashboard-link returns { url }.
  Owners only.
- POST /me/payments with method 'stripe_ach' returns the payment plus checkoutUrl. Statuses: pending,
  processing, succeeded, failed, returned, voided, with failureReason on failed or returned.

Notifications

- Existing push token registration stays. GET and PUT /me/notification-preferences with { messages,
  workOrders, payments, rentReminders, lease }. POST /me/push/test. Every push has data { type, ...ids
  }, type is one of message, work_order, rent_due, rent_overdue, payment, lease, stripe_onboarding, ids
  are conversationId, workOrderId, chargeId, paymentId, leaseId, tenancyId.

Pages

- GET /privacy, /terms, /support on the API host.

## KEEP (do not regress)

- Folder layout util/ store/ constants/ features/ components/ navigation/.
- ScreenState, InlineError and DataScreen loading, error and empty states on every data screen.
- The 10A WorkOrderForm and Input (errorText, counter).
- The lecture-style auth screens components/Auth/{AuthContent, AuthForm, AuthInput, LoadingOverlay}
  and the signed-out navigation (only the auth screens registered while signed out, Log Out lands on
  Login and clears data).
- expo-secure-store token storage with the AsyncStorage fallback (util/sessionStorage.js) and Face ID
  app lock.
- util/fitFontSize.js and the hero number fix (SummaryBlock, KpiTile, Rent Ledger balance), and the
  empty-state fixes.
- navigation/navigationMap.js, screenCoverage.js, useRefreshOnFocus, the diagram script and the
  map-driven tests.
- Hearth design system, light and dark themes (Fraunces and DM Sans).
- Docs and assignment write-ups. Do not delete them, add notes instead.

## PHASE 0: ORIENTATION

- Read the code that matters: constants/config.js, util/http.js, util/auth.js, util/sessionStorage.js,
  util/data/\*, store/\*, navigation/\*, components/Auth/\*, app.json or app.config.js, package.json,
  eas.json if present.
- Create docs/PROGRESS.md, docs/decisions.md, docs/MANUAL_STEPS.md.
- List every screen and context that touches data so nothing is missed when the data layer is
  rewritten.

## PHASE 1: THE SWAP TO THE EXPRESS API

1. constants/config.js: replace the Firebase settings with EXPO_PUBLIC_API_BASE_URL (trim trailing
   slash, read inside a function so tests can set it). In a release build (not \_\_DEV\_\_) throw a clear
   startup error if it is not https. Update .env.example. Document the old Firebase values only as
   legacy for the milestone-2-firebase and assignment-12-auth branches.
2. util/api.js: a fetch client. Bearer auth, JSON parsing, one consistent ApiError (status, code,
   message, field errors from the API's zod responses, request id from X-Request-Id), a request
   timeout, retry with backoff only for idempotent GETs on network errors, ONE refresh on 401 and a
   single retry, concurrent 401s share one in-flight refresh, and a failed refresh signs the user out
   and lands on Login. Never log tokens or response bodies that hold personal data.
3. util/auth.js and store/AuthContext.js: replace Firebase Auth with the API's register, login,
   refresh and logout. Same screens, same inline validation, same server error display, friendly
   messages for API error codes. Session restore on app start is offline tolerant (show the cached
   user, refresh in the background). Logout revokes the refresh token through the API even if the
   call fails. Add forgot password only if the API has a reset endpoint, otherwise note it as missing
   in decisions.md.
4. Data layer: rewrite util/data/\* and the Firebase-specific parts of the store providers and contexts
   to call the API for properties, invites, tenants, tenancies, conversations, messages, work orders,
   ledger and charges, payments, leases, expenses, reports and reminders. Keep every module's exported
   function names and the shapes screens and contexts receive. Adapt API differences inside
   util/data, not in screens.
5. Remove the Firebase-era client business logic the server now owns: rent and late fee catch-up with
   deterministic ids and conditional PUT, authLinks, authUid and createIfAbsent. In real mode the
   ledger screens read server balances and never recompute. Keep the pure ledger math demo mode needs.
6. Delete util/http.js, scripts/fakeFirebase.mjs, scripts/fakeAuth.js, scripts/seedFirebase.mjs,
   database.rules.json, docs/firebase-setup.md and the Firebase provider tests. Replace with mocked
   fetch in tests, or a small scripts/fakeApi.mjs only if really needed. Update docs/data-model.md to
   describe the API-backed model.
7. Tests: util/api.js (auth header, error mapping, single refresh on 401, concurrent refresh dedupe,
   refresh failure signs out, https enforcement), the auth flow, and every rewritten util/data module
   (request path, body and response mapping).

## PHASE 2: REAL-MODE EXTRAS AND HARDENING

1. Realtime: socket.io for open conversations in util/socket.js with auth on the handshake, reconnect
   with backoff, token refresh handling, and fallback to the existing 8 second polling when the socket
   cannot connect.
2. Uploads: photo and attachment uploads on work orders and messages through the API's presigned
   upload flow. Image picker permission strings, resize and compress before upload, size limit,
   progress and retry, and a clear error state.
3. Hardening: a global error boundary with a friendly screen, an offline banner using NetInfo, no
   console.log of sensitive data in release builds, and graceful handling of a maintenance response if
   the API sends one.
4. Everything here is in try/catch so a failure never blocks a screen.

## PHASE 3: SOCIAL SIGN IN AND ACCOUNT DELETION (real mode only)

Google:

- Install @react-native-google-signin/google-signin and add its config plugin in app.config.js with
  the iOS URL scheme (the reversed iOS client id). Read the installed package's README for the current
  API instead of relying on memory. Client ids come from EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID and
  EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID, set per EAS profile and in .env.example.
- util/googleAuth.js wraps the library: configure once, signIn returns the idToken, signOut, and
  isGoogleAvailable() which is false in demo mode, in Expo Go, when the native module is missing, or
  when ids are unset. Cancellation is a quiet no-op, other errors map to a friendly message.

Apple:

- Install expo-apple-authentication and expo-crypto. Set the plugin and ios.usesAppleSignIn: true.
- util/appleAuth.js: isAppleAvailable() is true only on iOS in real mode when
  AppleAuthentication.isAvailableAsync() is true. signInWithApple generates a random rawNonce with
  expo-crypto, passes its SHA256 hex to Apple, requests FULL_NAME and EMAIL, and returns {
  identityToken, authorizationCode, rawNonce, fullName, email }. ERR_REQUEST_CANCELED is a quiet no-op.
  Apple only sends the name and email on the first authorization, so send them to the API in that same
  request.

UI:

- Login and Register screens get an "or" divider and the buttons under the existing form: the official
  AppleAuthentication.AppleAuthenticationButton first (SIGN_IN type, black or white by theme, matching
  size and prominence with Google), then a GoogleButton component in components/Auth/. Do not restyle
  the existing components. Hide each button when its availability check is false. Use the existing
  LoadingOverlay and InlineError. Handle 409 ACCOUNT_EXISTS with a clear message to log in with the
  password and link the provider from Settings.
- New "Finish setup" screen for needs_profile, registered among the signed-out screens only: shows the
  provider email read only, asks for name (prefilled, editable), role (owner or tenant) and invite code
  for tenants with the same inline validation as Register, posts to /auth/social/complete. The
  signupToken is held in memory only and never stored. If it expires, go back to Login with a message.
  Add it to navigation/navigationMap.js and screenCoverage.js and rerun npm run diagram.
- AuthContext gets signInWithGoogle and signInWithApple returning the same session shape as email
  login. Logout also calls Google signOut. For Apple users, on app start do a best effort
  getCredentialStateAsync check and sign out if revoked, never blocking startup or offline start.
- Settings gets a "Sign-in methods" section from GET /me/identities: Email, Google and Apple status,
  Link (asks for the current password first when the user has one), Unlink with confirm (disabled with
  an explanation when it is the last method). Label relay addresses "Hidden by Apple" wherever that
  user's email is shown. Users without a password do not get a Change Password or Forgot Password
  option that cannot work, show a short explanation.
- Delete my account in Settings calls DELETE /me after a confirmation step that explains what is
  deleted, what is kept, and that Apple or Google sign in will be disconnected. Handle the API's blocked
  cases (owner with active tenancies, unsettled payments) with readable messages. On success sign out
  of everything and clear all local data.
- Tests (mock the libraries and fetch): buttons hidden on Android, in demo mode and when unavailable,
  nonce generated and the hashed value goes to Apple, existing user success for each provider, new user
  goes to Finish setup and completes, Apple first-time name captured, cancel is quiet, 409 message,
  expired signup token, link and unlink including the last method blocked, logout calls Google
  signOut, revoked Apple credential signs out, relay label, account deletion success and blocked cases.

## PHASE 4: STRIPE CONNECT AND ACH PAYMENTS

Owner onboarding:

- Owner Settings and the owner home show a "Get paid" card until the account is ready. States from GET
  /me/stripe/account: not_started, in_progress, restricted, ready. The button opens the hosted
  onboarding url with expo-web-browser (openAuthSessionAsync with the app's deep link return). After it
  closes, refetch status, never trust the redirect. A "Manage payouts" row opens the dashboard link
  once ready. Tenants never see any of this. Owners without a ready account keep manual payment
  tracking.

Tenant payment:

- Pay Rent adds "Pay with bank account (ACH)". A short explanation shown before first use: bank
  payments take a few business days and can be returned. It posts to /me/payments with the charge ids,
  integer cents amount and an idempotency key, disables the button during the request, opens
  checkoutUrl with expo-web-browser, then refetches the payment. If the owner is not ready, show a
  clear message and keep the manual options.
- Show real states with ScreenState and InlineError: pending, processing, succeeded, failed (with
  reason), returned. Poll the payment every few seconds for up to a minute while the screen is open,
  then say it will update on its own.
- Balances come only from the server. Pending ACH appears in history and does not reduce the balance.
  A returned ACH shows as returned and the balance goes back up. Owners see "Bank (ACH)" with status in
  ledger and payment history. Owners cannot start one.
- Make sure the app scheme exists in app config for the return and refresh deep links, and that the
  API's STRIPE_RETURN_URL and STRIPE_REFRESH_URL values to use are written down in
  docs/MANUAL_STEPS.md.
- Demo mode: a clearly fake "Pay with bank account (demo)" that marks a local payment succeeded after a
  short delay, no network.
- Tests: onboarding state mapping, request body and idempotency key, browser open (mock
  expo-web-browser), each payment status mapping, double tap, and balance behavior for pending,
  succeeded and returned.

## PHASE 5: PUSH NOTIFICATIONS

- Install expo-notifications and expo-device. util/push.js asks for permission after login at a
  sensible moment with a short in-app explanation first (never on the login screen), gets the Expo
  push token with the EAS projectId, registers it with the API's existing push endpoint (device id,
  platform, app version), re-registers when the token changes, and unregisters on logout before the
  session is cleared. Denied permission never breaks anything.
- Settings, Notifications screen: system permission state with a link to system settings when denied,
  per-category toggles from GET and PUT /me/notification-preferences (messages, work orders, payments,
  rent reminders, lease), payment failures and returns shown as always on, and a "Send test
  notification" row calling POST /me/push/test.
- Foreground: show a banner and refetch the affected screen's data. Tapping a notification deep links
  using data.type and the ids: message to the conversation, work_order to the work order, rent_due and
  rent_overdue and payment to the rent ledger or payment detail, lease to the lease, stripe_onboarding
  to the Get paid card. Handle cold start from a tap and the signed-out case (store the target, go to
  Login, navigate after sign in). Add every new route to navigation/navigationMap.js and
  screenCoverage.js.
- Badge count from unread messages only if the API exposes a count, otherwise skip and note it.
- Everything in try/catch and a no-op in demo mode, in Expo Go where unsupported, and on simulators.
- Tests: token registration and unregistration, permission denied, preference toggles, deep link
  routing for each type, signed-out tap.

## PHASE 6: RELEASE ENGINEERING (EAS)

- eas.json with development (dev client), preview (internal distribution, staging API) and production
  (production API) profiles, each setting EXPO_PUBLIC_API_BASE_URL and the Google client ids,
  production with autoIncrement build numbers, and an iOS submit profile.
- app.config.js (convert from app.json only if needed): name, slug, scheme, ios.bundleIdentifier (use a
  clearly marked placeholder com.rentwell.app and note in MANUAL_STEPS that I must change it to my own
  before the first build), version, buildNumber, icon and splash checked, plain-language
  NSFaceIDUsageDescription and photo library and camera usage strings, expo-updates with a
  runtimeVersion policy and channels per profile, extra.eas.projectId (placeholder plus the step to
  run npx eas init).
- Add expo-dev-client. Explain that Expo Go is no longer the main test path because Google sign in,
  Apple sign in, push and payments need a dev build.
- Optional crash reporting with Sentry behind an env var DSN, no-op when unset, PII scrubbed.
- docs/release.md for me, in order: Apple Developer enrollment and App Store Connect app record, npx
  eas login and npx eas init, building the dev client for my iPhone, a preview build, TestFlight
  internal testing, the production build and eas submit, and OTA updates with eas update and when an
  OTA is not allowed (native changes need a new build). Every command in its own block.
- docs/app-store.md: a checklist for review (privacy policy and support URLs from the API's /privacy
  and /support pages, App Privacy answers based on what the app actually collects, listed out, a demo
  account for the reviewer with seeded landlord and tenant where I put the credentials (do not commit
  them), account deletion done, a note on why rent payments do not use in-app purchase because they
  pay for real-world services, Sign in with Apple present because Google is offered, screenshot sizes,
  age rating, and a short review notes text). Mark clearly that wording needs my review.

## PHASE 7: DOCS AND FINAL AUDIT

- Update README.md and CLAUDE.md. Add a dated entry to docs/project_journal.md in plain first person
  with no em dashes about moving to the Express API on AWS with social sign in, payments and push. Add
  a short note at the top of ASSIGNMENT_AUTH.md that the Firebase version lives on the
  assignment-12-auth branch. Update docs/data-model.md.
- Run the full test suite, lint and format. Rerun npm run diagram if navigation changed.
- If a local rent-well-api is reachable (docker-compose Postgres on 5434, npm run dev on 4000),
  exercise register, login, refresh, list properties and send a message through util/api.js against
  it. Otherwise say so plainly.
- Grep for secrets, console.log of sensitive data and leftover Firebase references, fix what you find.
  Keep docs/PROGRESS.md final and docs/MANUAL_STEPS.md complete and ordered.

## FINAL REPORT (plain, first person, no em dashes)

- files changed per phase and test counts before and after
- the exact .env line for local use and the command to restart Metro with a clean cache
- the exact steps to build the dev client (and anything I must do first in Apple, Google, Stripe or
  Expo)
- the ordered list from docs/MANUAL_STEPS.md
- the iPhone checklist: email login and refresh, Google new and existing user, Apple new (real email and
  Hide My Email) and existing user, cancel on both sheets, collision with an existing email account,
  link and unlink in Settings, account deletion, owner Stripe onboarding, an ACH payment in test mode, a
  failed payment, a returned payment, push in foreground, background and cold start, notification
  preferences, photo upload, socket messaging and the polling fallback, Face ID, dark mode
- anything in the API contract that did not match what the screens needed
- the decisions recorded and anything I should decide
