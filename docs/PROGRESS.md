# Progress: moving real mode to the Express API

This is my running log for the long run that moves real mode off Firebase and onto the Express API in
`rent-well-api`, then adds social sign in, Stripe payments, push, and EAS release setup. Demo mode stays
fully local and offline the whole way.

Baseline on master at `4817784` before any change: 81 test suites, 938 tests, lint 0 errors and 5 known
warnings, Prettier clean.

## Phase 0: orientation (done)

- The API repo is next door at `../rent-well-api` (branch `main`, `d565045`). `API.md` there matches its
  routes. It has no "Mobile app contract" heading, so I read the whole file.
- The API has auth (`register-owner`, `register-tenant`, `login`, `refresh`, `logout`, `GET /me`),
  properties, invites, tenants, tenancies, conversations and messages, work orders, the rent ledger,
  leases, expenses, reports, reminders, uploads (presigned), push tokens, and Socket.IO.
- The API does **not** have yet: Google or Apple sign in, `/auth/social/complete`, `/me/identities`,
  `DELETE /me`, Stripe Connect (`/me/stripe/*`), `stripe_ach` payments, notification preferences,
  `/me/push/test`, `/privacy`, `/terms`, `/support`, password reset, or `DELETE /work-orders/:id`.
  Those parts of the app are built against the contract summary in the run prompt and listed in
  `docs/decisions.md`.
- The old Express-era client is in git at `3b4dc69` (`services/api.js`, `apiClient.js`, `socket.js`,
  `push.js`, the real-mode providers). I use it as a reference.

### Everything that touches data (checked off as Phase 1 moves it)

Stores and hooks:

- `store/AuthContext.js` (sign up, log in, refresh, log out, restore)
- `store/RemoteWorkOrdersProvider.js` (work orders)
- `store/ExpensesContext.js` (expenses, import)
- `store/LedgerContext.js` (ledgers, payments, charges, schedules, payment instructions)
- `store/MessagesContext.js` (conversations, messages, read)
- `store/TenantsContext.js` (properties, invites, tenants, tenancies, leases)
- `store/WorkOrdersContext.js` (trips, documents, checklists, mileage rate, budgets: Firebase only, the API has none)
- `features/reminders/hooks/useReminders.js` (reminder log and send)
- `features/leases/hooks/useLeaseActions.js` (renew moves the rent schedule)
- `features/profit/hooks/useProfitReport.js`, `useTaxSummary` (profit and tax summary)
- `components/Auth/AuthContent.js`, `features/auth/utils/authErrors.js`, `LoginScreen` (setup and error text)

Screens that read those stores (none of them should need changes, the shapes stay the same):
DemoBanner, LogoutButton, useAppRole, Login, RegisterOwner, RegisterTenant, Calendar, Checklist and
ChecklistDetail, Documents, AddExpenseModal, ImportExpensesCard, Expenses, YearEndReport, OnboardingCard,
Dashboard, DemoChooser, TenantHome, Welcome, InviteTenant, Leases, AttachmentImage, MessageThread,
Messages, Mileage, OwnerPaymentsView, PaymentFormModal, TenantPaymentsView, useLedgerReview,
PaymentDetail, Payments, TenantLedger, TaxSummarySheet, Profit, ReminderSheet, Search, Settings,
PastRequests, Properties, PropertyDetail, TenantDetail, TenantLease, Tenants, MyRequests, NewWorkOrder,
RequestDetail, WorkOrderDetail, WorkOrders, DrawerContent, headerButtons, tabBadges, useRefreshOnFocus.

Tests built on the fake Firebase (to move to a fake API): `util/http.test.js`, `util/auth.test.js`,
`util/data/*.test.js`, `store/AuthContext.test.js`, `store/firebaseProviders.test.js`,
`navigation/firebaseFlows.test.js`, `navigation/authFlows.test.js`, `navigation/screenCoverage.test.js`,
`navigation/emptyStates.test.js`, `features/auth/screens/authScreens.test.js`,
`features/expenses/utils/receiptWording.test.js`, `scripts/seedRunner.test.js`.

## Phase 1: the swap to the Express API (done)

Commits `37bd464` (docs) through `699c590`. Tests: 81 suites and 938 tests before, 74 suites and 894 tests
after (the Firebase-only suites went, `util/api.test.js`, `util/auth.test.js`, `util/data/data.test.js`,
`store/apiProviders.test.js`, and `navigation/apiFlows.test.js` replaced them).

- `constants/config.js`: `EXPO_PUBLIC_API_BASE_URL`, `apiConfigProblem`, `assertApiConfig` (App.js calls it,
  a release build without https stops at launch).
- `util/api.js`: bearer token, one `ApiError` (status, code, message, `field_errors`, `request_id`),
  15 second timeout, GET retries on network errors, one shared refresh on 401 and one retry, `onApiEvent`
  for `read_only` and `maintenance`.
- `util/auth.js` and `store/AuthContext.js`: API register, login, refresh (single use tokens, saved first),
  logout (revokes the refresh token even if the call fails), offline tolerant restore with `GET /me`.
  `util/logoutTasks.js` lets push and Google hook into logout.
- `util/data/*`: workOrders, messages, expenses, tenants, properties, leases, ledger, reminders, reports.
- Providers: TenantsContext and LedgerContext are back on the server's rules and balances, work orders,
  expenses, messages, reminders, and profit call the API. Trips, documents, checklists, the mileage rate,
  and budgets live on the phone per account.
- Removed: `util/http.js`, the fake Firebase and Auth, the seed scripts, `database.rules.json`,
  `docs/firebase-setup.md`, `util/data/{users,invites,records,pushId,mileage,documents,checklists,settings}.js`.
- `scripts/testing/fakeApi.js` is the in-memory API the tests use. `util/socket.js` is the event bus so far.

## Resume check (2026-12-01)

- The spec is saved as `docs/BUILD_PROMPT.md` (the first session never wrote it to disk).
- Phase 0 and 1 complete. Phase 2 had only its packages installed (`socket.io-client`,
  `@react-native-community/netinfo`, `expo-image-manipulator`, uncommitted in package.json), no code.
  Phases 3 to 7 not started.
- Baseline before new work: 74 suites, 894 tests, lint 0 errors and the 5 known warnings, Prettier clean.
- This session runs Phases 2 and 3 (decision 9).

## Phase 2: real-mode extras and hardening (done)

Tests: 74 suites and 894 tests before, 77 suites and 913 tests after.

- `util/socket.js`: Socket.IO with the token on the handshake, backoff from 1 to 30 seconds, one refresh on
  `UNAUTHORIZED`, rejoin after a reconnect, `failed` after 3 tries. MessagesContext gets `message:new` and
  `message:read` live and only polls the open thread when the socket isn't connected. Work orders listen
  for `workorder:new` and `workorder:updated`, tenants for `tenancy:updated`. AuthContext hands a refreshed
  token to the socket. Tests: `util/socket.test.js`, the live messages test in `store/apiProviders.test.js`.
- `util/uploads.js`: shrink to 1600 px JPEG, 10 MB check, sign, PUT with progress through
  XMLHttpRequest, one retry with a fresh signature, cached 5 minute download urls. Used by work orders
  (new orders and tenant photos on Request), message photos, and payment receipts. `RemoteImage` and
  message attachments resolve keys through it. Photo and camera strings are in `app.json`.
  Tests: `util/uploads.test.js`.
- Hardening: `components/ErrorBoundary.js` around the app, `components/ConnectionBanner.js` (offline from
  NetInfo, maintenance from a 503), release builds don't log. Tests: `components/hardening.test.js`.

To check on a phone (not verified here): socket messages between two phones, the polling fallback with
the API's socket blocked, a photo upload on cellular, the offline line in airplane mode.

## Phase 3: social sign in and account deletion (done)

Tests: 77 suites and 913 tests before, 79 suites and 941 tests after.

- Packages: `@react-native-google-signin/google-signin`, `expo-apple-authentication`, `expo-crypto`.
  `app.config.js` adds the Google plugin with the reversed iOS client id when it's set, `app.json` has the
  Apple plugin and `ios.usesAppleSignIn`.
- `util/googleAuth.js` (lazy native module, hidden in the demo, Expo Go, and without ids, quiet cancel,
  sign out) and `util/appleAuth.js` (iOS only, SHA256 nonce, first-time name and email, quiet cancel,
  revoked check, "Hidden by Apple" label).
- `util/auth.js`: `googleSignIn`, `appleSignIn`, `completeSocialSignUp`. `util/data/identities.js`:
  identities, link, unlink, `deleteAccount`.
- AuthContext: `signInWithGoogle`, `signInWithApple`, `completeSocialSignUp`, `pending_social` (memory only),
  `auth_notice`, Google sign out and the Apple id as logout tasks, the revoked Apple check after launch,
  `forgetAccount` clears every key for the account.
- UI: `components/Auth/SocialSignIn.js` and `GoogleButton.js` under the form on Log In and both sign ups
  (one new `belowForm` slot in AuthContent), `FinishSetupScreen` (signed-out, in the map, coverage, and
  diagram), Settings `SignInMethodsCard` and `DeleteAccountCard`, the profile email label.
- Fake API: Google, Apple, social complete, identities, and `DELETE /me`.
- Tests: `util/socialAuth.test.js`, `features/auth/screens/socialSignIn.test.js`.

To check on a phone (not verified here): the Apple and Google sheets, Hide My Email, cancel on both,
stopping Sign in with Apple in iOS Settings and relaunching, the Apple button in dark mode.

## Phase 3 reconciled with the API (done, `76f0238`)

rent-well-api now documents the Phase 3 routes, so the guessed codes were replaced with the real ones
(decision 19). A password log in for a Google or Apple only account shows the normal wrong email or
password message (the API sends the generic 401).

## Resume check (2026-12-01, later)

Phase 4 was partial: the Stripe data module, browser helper, status helpers, the `rentwell` scheme, and
`expo-web-browser` were uncommitted but coherent, so they were kept and finished. Baseline before: 79
suites, 943 tests, lint 0 errors.

## Phase 4: Stripe Connect and ACH payments (done)

Tests: 79 suites and 943 tests before, 80 suites and 959 tests after.

- `util/data/stripe.js` (account, onboarding link, fresh link, dashboard link, `startBankPayment`),
  `util/stripeBrowser.js` (in-app browser with the `rentwell://` returns), `features/payments/utils/stripeHelpers.js`
  (card per account state, bank payment words, polling limits). `app.json` has `scheme: rentwell`.
- Owner: `useStripeAccount` and `GetPaidCard` on the Dashboard (until ready) and in Settings (Manage payouts
  once ready). Never shown to tenants, in the demo, or when the server answers 501.
- Tenant: "Pay with bank account (ACH)" under I Paid opens `BankPaySheet` (explanation, amount, one
  idempotency key per sheet), then Stripe Checkout, then Payment Record. Payment Record shows the bank
  payment's meaning and polls for a minute (`useBankPaymentPolling`). "Bank (ACH)" is the method label
  everywhere, and a returned payment shows its reason.
- Ledger store: `payByBank` (the API in real mode, a fake cleared payment after 1.5 seconds in the demo).
  Balances still come only from the server.
- Fake API: the Stripe routes, bank payments with idempotent replay, `setPaymentStatus` for webhook moves.
- Tests: `features/payments/stripe.test.js`.

To check on a phone (not verified here): Stripe onboarding and the return into the app, an ACH test payment,
a failed and a returned test payment, the refresh link after waiting on the onboarding page.

## Resume check (2026-12-02)

Clean tree at `06807b8`, Phases 0 to 4 done. Baseline: 80 suites, 959 tests, lint 0 errors, Prettier clean.

## Phase 5: push notifications (done)

Tests: 80 suites and 959 tests before, 81 suites and 976 tests after.

- `util/push.js` (permission, Expo push token with the EAS project id, `POST /push-tokens` with the phone's
  IANA `timeZone`, unregister on log out, badge, listeners), `util/data/push.js` (tokens, preferences, test
  push), `util/pushEvents.js` (a push while open, for screens that load their own data).
- `features/notifications/`: `PushManager` (next to the navigator: the one-time explanation sheet, register
  when allowed and again on return or token change, foreground reloads, taps including cold start and
  signed out, badge), `PushPromptSheet`, `NotificationsScreen` (permission, five switches, always-on payment
  problems, Send test notification), `utils/pushRoutes.js` (data.type to screen), `utils/notificationHelpers.js`.
- New route `Notifications` (Settings row, drill, all four situations). Map, coverage, and diagram updated.
- `AuthContext.reloadUser` (tenant lease pushes reload `GET /me`), `useStripeAccount` reloads on a
  `stripe_onboarding` push. `expo-notifications` and `expo-device` installed, plugin in `app.json`.
- Fake API: the final push routes, preferences, and test push. Tests: `features/notifications/push.test.js`.

To check on a phone (not verified here): the explanation and the system prompt, a test push, a push in the
foreground, background, and cold start, a tap while signed out, the badge, and the switches.

## Phase 6: release engineering (done)

Tests: 81 suites and 976 tests before, 82 suites and 983 tests after. `npx expo-doctor` passes 21 of 21,
and `npx expo export --platform ios` bundles.

- `eas.json`: development (dev client, internal), development-simulator, preview (internal, staging API),
  production (production API, autoIncrement), one channel each, and an iOS submit profile. Remote build
  numbers.
- `app.json`: bundle id placeholder `com.rentwell.app`, buildNumber, Android package, non-exempt encryption
  false, `runtimeVersion` from the app version, `extra.eas.projectId` placeholder, `expo-updates` and
  `expo-dev-client` plugins, `author` removed (schema). `app.config.js` adds the updates URL once the
  project id is real.
- `util/crashReporting.js`: Sentry behind `EXPO_PUBLIC_SENTRY_DSN`, scrubbed, the error boundary reports to it.
- `docs/release.md` and `docs/app-store.md` (needs my review). Tests: `util/release.test.js`.
- Installed: `expo-dev-client`, `expo-updates`, `@sentry/react-native`, and SDK patch updates.

## Phase 7: docs and final audit (done)

Tests: 82 suites and 983 tests, before and after (docs only). Lint 0 problems, Prettier clean, expo-doctor
21 of 21, `npx expo export --platform ios` bundles.

- README (the API backend on top, the Firebase section kept and marked as its branch), CLAUDE.md (backend,
  extras, release, status, next up), a dated journal entry, a note at the top of `ASSIGNMENT_AUTH.md`, and
  the new resources in `docs/data-model.md`. `docs/MANUAL_STEPS.md` has an ordered list at the top.
- Local API check: rent-well-api was reachable (Postgres on 5434, the server started on 4000 with its jobs
  off). Through `util/api.js` and the data modules: register owner, log in, refresh (the token rotated), make
  and list a property, invite and register a tenant, list conversations, send and read a message, register a
  push token with a time zone, change and read notification preferences, remove the token. All worked. It
  left test accounts named `smoke-owner-<time>@example.com` and `smoke-tenant-<time>@example.com` in the local
  dev database. The script was temporary and isn't committed.
- Audit: no secrets in tracked files, no `.env` tracked, no log line prints a token, password, or email.
  Two document messages still said "Firebase Storage" on screen, now they say the server can't store
  documents yet. Remaining "Firebase" mentions are comments (kept word for word), the variable names in old
  tests, and the docs about the Firebase branches.

## Final state

Every phase (0 to 7) is done and committed on master. Nothing has been pushed. Device behavior is not
verified here: Face ID, SecureStore, sockets, Google and Apple sheets, the Stripe browser return, push in
every app state, and dark mode on a phone are all on the iPhone checklist.

## Next session

Nothing left in the spec. Next is the human list in `docs/MANUAL_STEPS.md` and the iPhone checklist.

## Assignment 14: native device features (2026-12-02, done)

Two features, both on real app data, both in the demo offline:

- A: camera and photo library (expo-image-picker) on the work order form and the tenant's request screen.
- B: location and maps (expo-location, react-native-maps): pin a property from the property form, the
  Properties Map screen, and a small map on Property Overview.

Log:

1. Feature A: `util/photoPicker.js` (asks right before the picker, quiet cancel, a plain result for denied or a
   camera that can't open), `components/PermissionNotice.js` (the inline reason with Open Settings when the
   phone won't ask again), the buttons are "Take photo" and "Choose from library" in `WorkOrderPhotos` and
   `RequestDetailScreen`. Committed.
2. Feature B data: `expo-location` ~57.0.24 and `react-native-maps` 1.27.2 through `npx expo install`,
   `features/tenants/utils/propertyLocation.js` (pure: read, check, round, region, address line) and
   `deviceLocation.js` (permission, fix with a last-known fallback, reverse geocode, geocode, never throws),
   latitude and longitude in `createProperty`, `fromApiProperty`, the demo store (both or neither, null
   clears), the fake API, and three seeded demo properties in Springfield, IL (9 Birch Ln is new and vacant).
   app.json: the three iOS strings and the expo-location plugin with only "when in use" (no background).
   Committed.
3. Feature B screens: the property form's location part (Use my current location, Find address on map,
   Remove location, a quiet geocode try on save), `PropertiesMapScreen` (route `PropertiesMap`, owner drill,
   pins, a card with Open Property, empty state, the blue dot only when location was already allowed), a small
   map on Property Overview, the map button in the Properties header and under Add Property, the navigation
   map, coverage matrix, screens index, and the diagram. Tests: `PropertyFormModal.test.js`,
   `navigation/deviceFeatures.test.js`. Committed.
4. Docs: README section (features, permissions, demo), `docs/ASSIGNMENT_14.md` (submission paragraph, shot
   list, denied walkthrough, checklist and zip), decisions 39 to 44, MANUAL_STEPS section 12, CLAUDE.md.
   Committed.

Checks: 89 suites and 1040 tests pass (82 and 983 before). Lint has 2 errors and 7 warnings, the same as
before this work (PushManager "Cannot access refs during render", NotificationsScreen "setState in an
effect", both untouched, the Phase 7 note said 0, so a lint plugin likely got stricter). Prettier clean,
expo-doctor 21 of 21, `npx expo export --platform ios` bundles.

Not verified without a device: the real system prompts, Open Settings landing on the app's page, the
camera itself, a real GPS fix and reverse geocode, map tiles and marker taps on a phone, and real-mode pins
against rent-well-api (its migration 019 was still uncommitted in the API folder when I checked).

Resume notes: nothing left in the spec. If picking this up, run `npm test`, then the iPhone steps in
`docs/ASSIGNMENT_14.md` section 3 and MANUAL_STEPS section 12.

## 2026-12-02: Android work order photo didn't show (real mode, Expo Go, local API)

- Found: the API's `storage/uploads` had the newest two photos at 14 bytes each, and the bytes read
  `File not found`. `util/uploads.js` read the photo with `fetch(uri).blob()`. On the Android phone Expo's
  fetch answered the `file://` photo with that error text, nothing checked `response.ok`, the app signed for
  14 bytes, and the server saved the text as the `.jpg`. The image couldn't decode, so the work order showed
  no photo. The "Response.blob() is using React Native's Blob" warning came from that same `.blob()` call.
- Fix: the size now comes from `getInfoAsync` and the PUT goes through `createUploadTask` from
  `expo-file-system/legacy` (raw bytes read natively, `BINARY_CONTENT`, exactly the signed method and headers,
  so `Content-Type: image/jpeg` and no Authorization, with progress). A `content://` photo is copied to the
  cache first. No `.blob()` anywhere now, so no LogBox change was needed.
- Display: `getAttachmentUrl` puts the API base url in front of a relative url. `RemoteImage` keeps a spinner
  over the photo until it draws, shows "Photo didn't load / Tap to retry" after one automatic fresh link, and
  logs the url without its query (the signature) plus the native error.
- Already checked: the API's `PUBLIC_BASE_URL` matches the app's `EXPO_PUBLIC_API_BASE_URL`, and Expo Go
  allows http image loads. A dev build on Android would need cleartext allowed for an http API (release
  builds require https anyway).
- Checks: 90 suites and 1049 tests pass. Lint has the same 2 old errors. The 2 extra `import/no-duplicates`
  warnings come from the uncommitted LogBox lines in App.js, which I left out of the commit. Android export
  bundles.
- Photos uploaded before this fix stay broken (they're 14 bytes on the server). Retest with a new photo.
