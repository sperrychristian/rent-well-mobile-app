# Decisions

Choices I made during the move to the Express API, one per entry: the decision, why, and what I could
have done instead. Newest at the bottom.

## 1. Build the missing server routes against the contract summary

- **Decision:** social sign in, account deletion, Stripe Connect, ACH, notification preferences, the
  push test, and the `/privacy`, `/terms`, `/support` pages are built in the app against the contract
  summary from the run prompt, because `../rent-well-api` doesn't have them yet.
- **Why:** `API.md` wins where it covers something, but it doesn't cover these at all, so there was
  nothing to disagree with.
- **Alternative:** wait for the server. That would have blocked half the run.

## 2. Password rule back to 10 characters

- **Decision:** new passwords need 10 characters again (Firebase-era rule was 8).
- **Why:** `POST /auth/register-*` turns away anything shorter, so the phone checks the same rule first.
- **Alternative:** keep 8 and let the server's validation message show. Worse, the error comes late.

## 3. No forgot password yet

- **Decision:** no Forgot Password link.
- **Why:** `rent-well-api` has no reset endpoint. A link that can't work is worse than none.
- **Alternative:** build it against a guessed route. Added to the API wish list in MANUAL_STEPS instead.

## 4. Work order edits follow the API's limits

- **Decision:** in real mode a landlord's edit only changes priority, contractor, and estimate (title and
  description show read only), a sent tenant request only takes photos, the preferred date is demo only,
  and there's no Delete button. The provider strips anything else before the PATCH.
- **Why:** the API's PATCH schema is strict (unknown fields are a 400) and it has no delete route.
- **Alternative:** keep the Firebase-era "edit everything" form and silently drop the changes. Confusing.

## 5. Trips, documents, checklists, mileage rate, and budgets live on the phone

- **Decision:** these go back to AsyncStorage per account, and a new signed-in account starts empty.
- **Why:** the API has no routes for them. Losing them on a reinstall is the tradeoff until it does.
- **Alternative:** keep them on Firebase alongside the API. Two backends is more to break.

## 6. A fake API for the tests instead of hitting a real server

- **Decision:** `scripts/testing/fakeApi.js` answers every route the app uses, in memory, running the
  demo's own rule functions, and the full-app flow tests run against it.
- **Why:** the full-app tests (auth flows, screen coverage, empty states, provider flows) stay meaningful
  without Docker. Mocked fetch is used for the request-shape tests.
- **Alternative:** mock each util/data module. That would test the mocks, not the screens.

## 7. Profit comes from the server again

- **Decision:** a real landlord's Profit screen and tax summary use `GET /reports/profit` and
  `/reports/tax-summary`, refetched when the loaded expenses or counted payments change.
- **Why:** the server owns the money math. The demo keeps the phone version (`profitMath.js`).
- **Alternative:** keep computing on the phone from the loaded ledgers.

## 8. A 503 with no body means maintenance

- **Decision:** a 503 with no error body is `MAINTENANCE` with "down for a short update" words.
- **Why:** that's what a load balancer sends during a deploy, and it's nicer than a generic error.
- **Alternative:** treat it as any server error.

## 9. Resumed session runs Phases 2 and 3

- **Decision:** the resume prompt's "phases to run" was left as a placeholder, so this session runs the
  next two incomplete phases (2 and 3), the prompt's own example.
- **Why:** it's the default the prompt suggested, and it ends on a clean phase boundary.
- **Alternative:** run one phase, or everything left.

## 10. Release builds don't log at all

- **Decision:** App.js replaces `console.log` with a no-op when `__DEV__` is false.
- **Why:** it's the one change that guarantees nothing personal (names, emails, message text) ends up in a
  device log, without auditing every log line. Tokens were already never logged.
- **Alternative:** a logger with levels and scrubbing. More code for the same result right now.

## 11. The offline line is a frame around the navigator

- **Decision:** `ConnectionBanner` wraps the navigator, takes the status bar inset itself while it shows,
  and hands the screens a top inset of 0. Signed-in accounts only, never the demo.
- **Why:** a banner over the header would hide titles, and one above it would leave a double gap.
- **Alternative:** a floating toast. Easy to miss, and it would cover content.

## 12. Expense receipts stay on the phone for now

- **Decision:** work order photos, message photos, and payment receipts upload to the API. Expense
  receipts don't yet (the expense form still hides the receipt picker for a real landlord).
- **Why:** the spec asked for work orders and messages, and payment receipts reuse the same form bits.
  The expense receipt flow touches the import and the CSV exports, so it's its own step.
- **Alternative:** do it now and risk the import's per-row receipt handling.

## 13. Socket failure means polling, not an error

- **Decision:** after 3 failed connects in a row the socket reports `failed` and the open thread goes back
  to the 8 second check, while socket.io keeps retrying with backoff (1 to 30 seconds) in the background.
- **Why:** messages keep working on networks that block websockets.
- **Alternative:** a long-polling transport fallback in socket.io. It needs sticky sessions on AWS.

## 14. Finish Your Account keeps the signup token in AuthContext memory

- **Decision:** a `needs_profile` answer goes into `pending_social` in AuthContext, and `FinishSetup` takes
  no route params. The token is never saved on the phone, and an expired one sends the person back to Log
  In with a one-time notice.
- **Why:** the navigation tests only allow id params, and the spec says the token lives in memory only.
- **Alternative:** pass it as a param. It would end up in the saved navigation state.

## 15. The Google plugin only goes in when the iOS client id is set

- **Decision:** a small `app.config.js` adds `@react-native-google-signin/google-signin` with the reversed
  iOS client id, and leaves it out when `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` is unset. `app.json` stays the
  main config (Apple's plugin and `usesAppleSignIn` are there).
- **Why:** the plugin throws at prebuild without `iosUrlScheme`, which would break every build that
  doesn't use Google yet.
- **Alternative:** convert all of app.json to app.config.js now. Phase 6 can do that if it needs to.

## 16. Error codes for identities and deletion are my best guess

- **Decision:** friendly words for `ACCOUNT_EXISTS`, `LAST_LOGIN_METHOD`, `CURRENT_PASSWORD_INVALID`,
  `IDENTITY_IN_USE`, `OWNER_HAS_ACTIVE_TENANCIES`, `ACTIVE_TENANCIES`, `UNSETTLED_PAYMENTS`, and
  `SIGNUP_TOKEN_INVALID` or `SIGNUP_TOKEN_EXPIRED`. Any other code shows the server's own message.
- **Why:** the contract summary only says "a clear code", and the API repo doesn't have these routes yet.
- **Alternative:** wait for the server. The fallback keeps it readable either way.

## 17. The Apple id is kept on the phone for the launch check

- **Decision:** after Sign in with Apple, the Apple user id (not a token) is saved in AsyncStorage so the
  next launch can call `getCredentialStateAsync`. Only a clear REVOKED signs out, a failed check never does.
  Log out and account deletion remove it.
- **Why:** Apple only answers the credential state for a user id, and the check must not block startup.
- **Alternative:** ask the API to track Apple revocations through Apple's server notifications.

## 18. Delete My Account sits after Log Out in Settings

- **Decision:** a destructive card at the very bottom, with a confirm that says what goes and what stays.
  On success the logout tasks run (Google sign out, Apple id, push later) and every AsyncStorage key ending
  in `_<user id>` is removed, then the app opens on Welcome.
- **Why:** hard to tap by mistake, and the App Store asks for in-app deletion.
- **Alternative:** a separate screen. More navigation for one button.

## 19. Phase 3 reconciled with the real API (replaces the guesses in 16)

- **Decision:** rent-well-api now documents the Phase 3 routes (API.md, Sign in with Google and Apple), so
  the app uses its real codes: `ACCOUNT_EXISTS`, `INVALID_ID_TOKEN`, `NOT_CONFIGURED` (501),
  `SIGNUP_TOKEN_INVALID`, `EMAIL_REQUIRED`, `PASSWORD_REQUIRED`, `INVALID_CURRENT_PASSWORD`,
  `IDENTITY_IN_USE`, `PROVIDER_ALREADY_LINKED`, `LAST_LOGIN_METHOD`, `OWNER_HAS_ACTIVE_TENANCIES`,
  `UNSETTLED_PAYMENTS`. The guessed `SIGNUP_TOKEN_EXPIRED`, `CURRENT_PASSWORD_INVALID`,
  `IDENTITY_ALREADY_LINKED`, and `ACTIVE_TENANCIES` are gone.
- Linking now tries without a password and only asks on `400 PASSWORD_REQUIRED` (the server skips it when
  the provider's verified email is the account's own), resending the same Google or Apple answer so the
  sheet shows once. Link and unlink use the list the server sends back. `social/complete` is a 200.
- A password log in for a Google or Apple only account gets the same generic 401 `INVALID_CREDENTIALS` as a
  wrong password, so the app shows the normal "That email or password isn't right."
- The delete confirmation now says what `DELETE /me` really does (photos deleted, messages and ledger rows
  kept without the name, a tenant's rentals end today, a landlord's properties removed).
- **Why:** API.md wins over the summary.
- **Alternative:** none, this is just following the contract.

## 20. Phase 4 follows API.md, not the summary

- **Decision:** the bank payment body is `{ method: 'stripe_ach', amountCents, appliesTo, tenancyId,
  note, idempotencyKey }` with no charge ids, the return links are `rentwell://stripe/return`,
  `rentwell://stripe/refresh`, and `rentwell://payments/checkout` (the app's scheme is `rentwell`), and
  the error codes are `OWNER_NOT_ONBOARDED`, `STRIPE_ACCOUNT_NOT_STARTED`, `STRIPE_ACCOUNT_NOT_READY`,
  and `NOT_CONFIGURED` (501, which hides the Get paid card).
- **Why:** API.md wins over the contract summary.
- **Alternative:** none.

## 21. The app never trusts a Stripe redirect

- **Decision:** after onboarding or Checkout closes (finished, canceled, or swiped away), the app asks the
  server again (`GET /me/stripe/account`, or the ledger and `GET /payments/:id`). The only thing it reads
  from a redirect is `rentwell://stripe/refresh`, which means "open a fresh link", and it does that once.
- **Why:** the link's `result=success` only means the person finished the page, not that money moved.
- **Alternative:** show success from the redirect. Wrong for ACH, which takes days.

## 22. The ACH explanation shows on the sheet every time

- **Decision:** the two-sentence note about clearing time and returns sits at the top of the bank payment
  sheet on every open, instead of only the first time.
- **Why:** it's short, it matters every time money moves, and there's no flag to keep in sync per account.
- **Alternative:** a one-time explainer saved per account.

## 23. One idempotency key per open sheet

- **Decision:** the bank payment sheet makes its key when it opens and reuses it for every retry, so a
  double tap or a retry after a dropped connection gets the same payment and the same Checkout page. The
  button also stays busy while the request runs.
- **Why:** the API replays a key with a 200 and the same payment.
- **Alternative:** a key per tap. A retry could start a second payment.

## 24. Payment Record checks a moving bank payment for one minute

- **Decision:** while a bank payment is `pending` or `processing` and Payment Record is showing, it asks
  the server every 4 seconds for up to 60 seconds, then says it will update on its own. The socket's
  `ledger:updated` and (in Phase 5) pushes keep it current after that.
- **Why:** ACH takes days, polling longer would only waste requests.
- **Alternative:** poll as long as the screen is open.

## 25. No owner refund button for Stripe payments yet

- **Decision:** `POST /payments/:id/refund` (refunding a bank payment through Stripe) isn't in the app yet.
  Owners refund from the Stripe dashboard (Manage payouts) for now. Hand-recorded refunds work as before.
- **Why:** the spec didn't ask for it, and it needs its own confirm and partial amount UI.
- **Alternative:** add it now.

## 26. The demo's bank payment is fake and instant-ish

- **Decision:** "Pay with bank account (demo)" waits 1.5 seconds and adds a cleared "Bank (ACH)" payment
  to the demo ledger, with no network and no browser.
- **Why:** the demo stays offline and shows what a cleared bank payment looks like.
- **Alternative:** show pending, then flip it. More timers for the same lesson.

## 27. Push tokens send only what the API takes

- **Decision:** `POST /push-tokens` gets `token`, `platform`, and `timeZone` (the phone's IANA zone from
  `Intl`), nothing else. The spec mentioned a device id and app version, but the API's contract has neither.
- **Why:** API.md wins, and an unknown field could fail its validation.
- **Alternative:** send them anyway and hope the schema ignores extras.

## 28. Push is off in Expo Go, on simulators, and without an EAS project id

- **Decision:** `util/push.js` does nothing in those places (and in the demo). Taps are still routed if one
  arrives, but nothing asks or registers. Settings, Notifications says why.
- **Why:** Expo Go no longer gets remote pushes for other apps' projects, a simulator has no push token, and
  `getExpoPushTokenAsync` needs the project id. Failing quietly keeps every other screen working.
- **Alternative:** try anyway and catch the errors. Same result with noisier logs.

## 29. The permission explanation shows once per account, 1.5 seconds after the home opens

- **Decision:** a short sheet ("Turn on notifications?") with Turn On and Not Now. Only Turn On shows the
  system prompt. Either answer is remembered under `rent_well_push_asked_<user id>`, and Settings,
  Notifications has a Turn On button (or a link to iPhone Settings once denied).
- **Why:** iOS only lets the app ask once, so it should be asked when the person knows why, never on Login.
- **Alternative:** ask after the first message or work order. Better timing, but more places to wire.

## 30. Push taps route on data.type only

- **Decision:** `features/notifications/utils/pushRoutes.js` maps the eight `data.type` values to screens
  by role and never reads `data.event`. Owner rent and payment pushes without a payment id open the
  tenancy's Rent Ledger, tenant rent pushes open Payments (the tenant's ledger), tenant lease pushes open
  the tenant home after reloading `GET /me`, owner lease pushes open the Lease screen, and
  `stripe_onboarding` opens Settings (where the Get paid card lives). `test` opens nothing.
- **Why:** the contract says so, and new events inside a known type still open the right place.
- **Alternative:** a separate Get paid screen for the Stripe push. Not needed while Settings holds the card.

## 31. A tap while signed out waits in memory

- **Decision:** the tap's data is held in memory, the app goes to Login, and after any sign in it opens
  for that account's role. It's never saved on the phone, and starting the demo drops it.
- **Why:** simple, and a push's ids shouldn't outlive the app run.
- **Alternative:** save it, so a tap survives the app being killed on Login. Rare and not worth the state.

## 32. The badge is the unread message count

- **Decision:** the app icon badge is the sum of `unreadCount` across conversations (the API exposes it on
  each conversation), set whenever the inbox changes, and cleared on log out. Server pushes don't set it.
- **Why:** it's the only count the API gives, and the spec asked for exactly that.
- **Alternative:** count open work orders or overdue rent too. Mixed meanings on one number.

## 33. Payment failures and returns show as "Always on"

- **Decision:** Settings, Notifications shows a fixed "Payment failed or returned, Always on" line with no
  switch. The server also ignores the payments switch for those (and for payout failures).
- **Why:** the spec and the API both say they can't be turned off.
- **Alternative:** a disabled switch. Looks broken.

## 34. Sentry without its config plugin

- **Decision:** `@sentry/react-native` is installed and starts only when `EXPO_PUBLIC_SENTRY_DSN` is set,
  with no default PII, no breadcrumbs, no screenshots, and a `beforeSend` that keeps only the account id
  and blanks emails, tokens, and names. The Sentry config plugin (source map upload) isn't added.
- **Why:** the plugin needs a Sentry auth token at build time, which is a secret, and a build without one
  can fail. Crashes still arrive, just with minified stack traces.
- **Alternative:** add the plugin and a `SENTRY_AUTH_TOKEN` EAS secret later (docs/MANUAL_STEPS.md).

## 35. Build numbers live on EAS

- **Decision:** `eas.json` uses `appVersionSource: remote`, and production has `autoIncrement`. The
  `buildNumber` and `versionCode` in `app.json` are only starting values.
- **Why:** the config is dynamic (`app.config.js`), so EAS can't write a new number back into a file.
- **Alternative:** local version source and bumping by hand.

## 36. Placeholders in config, never guesses

- **Decision:** the bundle identifier is `com.rentwell.app`, the EAS project id is
  `REPLACE_WITH_EAS_PROJECT_ID`, the API addresses and Google ids in `eas.json` start with `REPLACE`, and
  `ascAppId` is a placeholder. Push and updates stay off while the project id is a placeholder.
- **Why:** I don't have the real values, and a wrong real-looking value is worse than an obvious placeholder.
- **Alternative:** leave the fields out. Then nothing reminds me to fill them in.

## 37. Runtime version follows the app version

- **Decision:** `runtimeVersion: { policy: 'appVersion' }`, with one channel per build profile
  (development, preview, production).
- **Why:** the simplest policy, an update only reaches builds of the same version. I bump `version` on every
  native change.
- **Alternative:** `fingerprint`, automatic but harder to reason about.

## 38. `author` removed from app.json

- **Decision:** the `author` field is gone because the Expo config schema doesn't allow it (expo-doctor
  failed on it). The SDK 57 patch versions were also brought in line with `npx expo install --fix`.
- **Why:** a clean expo-doctor before the first EAS build.
- **Alternative:** ignore the warning.

## 39. Assignment 14: camera and maps as the two device features

- **Decision:** the camera and photo library (already used for work order photos) and location with maps
  for properties.
- **Why:** both fit what a landlord does: show the problem on a repair, and see the rentals in one place.
  Both run in Expo Go, so I can show them without a dev build.
- **Alternative:** contacts or calendar. The calendar is already in the app, contacts adds little.

## 40. One photo helper with an inline note instead of alerts

- **Decision:** `util/photoPicker.js` asks for the permission right before each picker and hands back
  picked, canceled, denied, or error. Screens show `components/PermissionNotice.js` on the screen, with Open
  Settings only when `canAskAgain` is false.
- **Why:** the two photo screens had the same code and an alert that said "allow in settings" even when the
  phone could still ask. An inline note leaves the rest of the form usable.
- **Alternative:** keep the alerts. Open Settings in an alert is easy to miss and blocks the screen.

## 41. Location is foreground only, and the map never asks

- **Decision:** only "when in use". The expo-location plugin in `app.json` turns off the Always strings,
  motion, and background modes. The map's blue dot shows only when permission was already granted.
- **Why:** a property only needs one fix while the owner stands at it. Asking on the map screen would be a
  prompt with no clear reason.
- **Alternative:** ask on the map. That breaks the "right before use" rule.

## 42. Geocoding is a fallback that never blocks a save

- **Decision:** Find address on map geocodes the typed address, and Save makes one quiet try when a new or
  changed address has no pin. Nothing found saves without a location. Reverse geocoding only fills an empty
  address box.
- **Why:** the property must always save, and I never want to type over what the owner wrote.
- **Alternative:** require a location. Many owners add properties from home, not on site.

## 43. Maps with react-native-maps and no config plugin

- **Decision:** `react-native-maps` with the default provider (Apple Maps on iOS, Google on Android), no
  config plugin and no API key in the repo.
- **Why:** it works in Expo Go as is. A key would be a secret-like value in `app.json`.
- **Alternative:** `expo-maps`, which needs a dev build. An Android dev build needs a Google Maps key
  (MANUAL_STEPS section 12).

## 44. Coordinates follow the server's rule in every mode

- **Decision:** `latitude` and `longitude` are both numbers or both null everywhere (API client, mapper,
  demo store, fake API), rounded to 6 decimals before sending, and strings are read as numbers.
- **Why:** the demo has to turn away what the server turns away, and `NUMERIC` columns can come back as text.
- **Alternative:** store a single `{ lat, lng }` object. The API sends two fields, so the app matches it.
