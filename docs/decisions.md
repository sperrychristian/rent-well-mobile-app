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
