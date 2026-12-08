# Working features audit (milestone 3 follow-ups)

Every screen in `navigation/navigationMap.js`, for a real signed-in owner and tenant against the hosted API (`https://api.rentwell.online`, the Lightsail deploy in `../rent-well-api/deploy`). Demo mode is local and not part of this table.

How I checked:
- Routes were matched against `../rent-well-api/docs/API_FOR_GUIDE.md`.
- Server settings were read from `../rent-well-api/src/config.js` and `deploy/docker-compose.yml`. I didn't read any secrets.
- **What the hosted deploy has:**
  - Local photo storage with signed URLs (`STORAGE_DRIVER: local`, `ALLOW_LOCAL_STORAGE_IN_PRODUCTION: 'true'`).
  - No Redis. That's fine for one server: Socket.IO and the rate limit stay in memory.
- **Not set up:**
  - Google and Apple client settings: `/auth/google`, `/auth/apple`, `/auth/social/complete`, and `/me/identities/*` linking answer 501 NOT_CONFIGURED.
  - Push credentials in the app build (no FCM for Android, no APNs key).
- **There is no email sending anywhere in the API.** No forgot password route, no email verification route, and invites aren't emailed.
- **Stripe:** bank payments use test keys. The server refuses a live key unless `ALLOW_LIVE_STRIPE` is set.

Flags live in `constants/features.js`.

Verdicts:
- **works:** works on the hosted API today.
- **local:** works on the phone with no server call.
- **hidden:** taken out of sight in this build. The flag that brings it back is named in the row.
- **fixed:** changed in this run.
- **degrades:** shows an honest message.
- **decision:** needs Christian's decision (the questions are at the end).

## Signed out

| Screen | Control | What it does | API route | In API_FOR_GUIDE | Needs a setting this deploy lacks | Verdict |
|---|---|---|---|---|---|---|
| Welcome | Log In, Sign Up, Try the Demo | Opens the auth screens or the demo chooser | none | - | no | local |
| Login | Email and password, Log In | Signs in | `POST /auth/login`, `GET /me` | yes | no | works |
| Login, Register Owner, Register Tenant | Sign in with Apple, Continue with Google, the "or" line | Social sign in | `POST /auth/apple`, `POST /auth/google` | yes | Google and Apple ids (501) | hidden: `EXPO_PUBLIC_APPLE_SIGN_IN=true`, real `EXPO_PUBLIC_GOOGLE_*` ids |
| Register Owner | Create account | Makes an owner and signs in | `POST /auth/register-owner` | yes | no | works |
| Register Tenant | Invite code, Create account | Makes a tenant from the owner's code | `POST /auth/register-tenant` | yes | no | works |
| Finish Setup | Role or invite code after a first Google or Apple sign in | Finishes a social account | `POST /auth/social/complete` | yes | Google and Apple (501) | hidden: only reachable through the social buttons, which are hidden |
| Login | Forgot password | - | none (no route, no email) | no | email | not in the app (decision 1) |
| Any | Email verification | - | none | no | email | not in the app, the API doesn't verify emails |

## Owner

| Screen | Control | What it does | API route | In API_FOR_GUIDE | Needs a setting this deploy lacks | Verdict |
|---|---|---|---|---|---|---|
| Dashboard | Summary, rent lines, open work orders, onboarding checklist | Reads the month | `GET /ledger/summary`, `GET /tenancies/:id/ledger`, `GET /work-orders`, `GET /properties`, `GET /tenants` | yes | no | works |
| Dashboard | Get paid by bank card | Starts Stripe onboarding | `GET`/`POST /me/stripe/account`, `POST /me/stripe/account/link` | yes | Stripe key (501 hides it) | works, test mode note added (A5) |
| Dashboard, Tenant Home | Search button | Searches loaded data | none | - | no | local |
| Work Orders | List, filters, sort, search, pull to refresh | Lists orders | `GET /work-orders` | yes | no | works |
| Work Orders | Add | Opens New Work Order | `POST /work-orders` (photos via uploads) | yes | no | works |
| Work Order | Start Work, Mark Resolved, priority, notes, contractor, estimate, Edit | Updates the order | `PATCH /work-orders/:id` | yes | no | works |
| Work Order | Add photos, view photos | Uploads and shows images | `POST /uploads/sign`, `PUT /uploads/local`, `GET /uploads/url`, `GET /uploads/local` | yes | no (local storage is on) | works |
| Work Order | Delete Work Order | - | none (no delete route) | no | - | hidden already (the API move) |
| Work Order | Add Expense | Adds an expense linked to the order | `POST /expenses` | yes | no | works |
| Work Order | Message Tenant | Opens the thread | `GET /conversations` | yes | no | works |
| Tenants | List, pending invites, Resend, Revoke, past tenants | Manage tenants and invites | `GET /tenants`, `GET /invites`, `POST /invites/:id/resend`, `POST /invites/:id/revoke` | yes | no | works |
| Tenant Profile | Message, Move, Assign, End Tenancy (with the Move-Out checklist offer) | Changes a tenancy | `GET /tenants/:id`, `POST /tenancies/:id/move`, `POST /tenancies`, `POST /tenancies/:id/end` | yes | no | works |
| Lease and Documents | Set, Edit, Renew, timeline | Lease routes | `GET`/`PUT /tenancies/:id/lease`, `POST /tenancies/:id/lease/renew` | yes | no | works |
| Leases | Every lease by end date | Reads leases | `GET /leases/expiring`, `GET /tenancies/:id/lease` | yes | no | works |
| Properties | Add, edit, delete, Use my current location, Find address on map | Property routes and device location | `POST`/`PATCH`/`DELETE /properties` | yes | no | works |
| Property Overview | Small map, Open in Maps | Shows the pin | none | - | Android: Google Maps key in the APK (native) | works with the SafeMap fallback on Android |
| Property Overview | Weather card | Forecast for the pin | Open-Meteo (`util/weather.js`, no key) | no (outside API) | no | works, needs the property to have a location |
| Property Overview | Payment instructions | Shown to tenants | `PATCH /properties/:id` | yes | no | works |
| Map of Your Properties | Pins, Open in Maps | Map of every property | none | - | Android map key (native) | works with the SafeMap fallback on Android |
| Invite a New Tenant | Pick or add a property, Create Invite, Share | Makes a code the owner shares through the share sheet (text, email app, anything) | `POST /invites`, `POST /properties` | yes | no (the code is shared by hand, never emailed) | works |
| Document Storage | Add, scan, open, share, edit, delete | Files stay on this phone per account | none (no document routes) | - | no | local |
| Condition Checklists | New, rooms, items, photos, sign off, export | Stays on this phone per account | none | - | no | local |
| Property Expenses | List, add, edit, delete, budgets, CSV export | Expense routes | `GET`/`POST`/`PATCH`/`DELETE /expenses` | yes | no | works |
| Property Expenses | Scan Receipt, receipt photos | One receipt photo per expense, uploaded after the expense is saved | `POST /uploads/sign`, `PUT`, `PATCH /expenses/:id` (`receiptKey`), `GET /uploads/url` | yes | no | works (final demo pass, it was hidden since milestone 2) |
| Property Expenses | Recurring | - | none | - | - | hidden already in real mode (the API has no recurring rules) |
| Property Expenses | Import old phone expenses card | Moves local expenses to the server once | `POST /expenses/import` | yes | no | works |
| Add Expense | Every field | Saves an expense | `POST`/`PATCH /expenses` | yes | no | works |
| Year-End Tax Report | Year, share | Built from loaded expenses | none | - | no | local |
| Profit | Year and property pickers, chart, tax summary sheet, share as text or CSV | The server's profit report and Schedule E summary | `GET /reports/profit`, `GET /reports/tax-summary` (json and csv) | yes | no | works |
| Mileage Log | Trips, rate | Stays on this phone per account | none | - | no | local |
| Payments and Rent | Month, collected, overdue, claims queue | Ledger reads | `GET /ledger/summary`, `GET /tenancies/:id/ledger` | yes | no | works |
| Rent Ledger | Record payment or refund, add charge, rent schedule, void, More sheet | Ledger writes | `POST /tenancies/:id/payments`, `POST /tenancies/:id/charges`, `PUT /tenancies/:id/rent-schedule`, `POST /charges/:id/void`, `POST /payments/:id/void` | yes | no | works |
| Rent Ledger | Send rent reminder | Previews and sends a reminder message | `GET /tenancies/:id/reminders/preview`, `POST /tenancies/:id/reminders`, `GET /tenancies/:id/reminders` | yes | no | works |
| Payment Record | Confirm, Reject a claim, receipt, share | Claim review | `GET /payments/:id`, `POST /payments/:id/confirm`, `POST /payments/:id/reject` | yes | no | works |
| Payment Record | Bank payment status | Follows a Stripe payment | `GET /payments/:id` | yes | Stripe webhook secrets (unknown on this deploy) | decision 2 |
| Settings | Manage payouts | Stripe Express dashboard | `GET /me/stripe/dashboard-link` | yes | Stripe key | works (test mode) |

## Tenant

| Screen | Control | What it does | API route | In API_FOR_GUIDE | Needs a setting this deploy lacks | Verdict |
|---|---|---|---|---|---|---|
| My Home | Rent line, Messages and Report an Issue cards, the read-only home | Reads the tenant's own data | `GET /me`, `GET /me/ledger`, `GET /work-orders` | yes | no | works |
| Add a Work Order (Report an Issue) | Every field, up to 5 photos | Creates a request | `POST /work-orders`, uploads | yes | no | works |
| My Repair Requests, Request | List, detail, Edit while Open, add photos | Work order routes | `GET`/`PATCH /work-orders/:id`, uploads | yes | no | works |
| Past Repair Requests | Former tenant list | Read only | `GET /work-orders` | yes | no | works |
| Payments and Rent | I Paid | Sends a claim | `POST /me/payments` | yes | no | works |
| Payments and Rent | Pay with bank account (ACH) | Stripe Checkout | `POST /me/payments` (stripe_ach) | yes | Stripe key; the landlord has to finish onboarding | works in test mode, test mode note added (A5); before the landlord onboards the sheet shows the server's "Your landlord hasn't finished setting up bank payments yet" (decision 3) |
| Payments and Rent | How to pay, Copy | The landlord's instructions | `GET /me/ledger` | yes | no | works |

## Both roles

| Screen | Control | What it does | API route | In API_FOR_GUIDE | Needs a setting this deploy lacks | Verdict |
|---|---|---|---|---|---|---|
| Message Inbox, Conversation | Threads, send, read receipts, unread badges, live updates | Messages | `GET /conversations`, `GET`/`POST /conversations/:id/messages`, `POST /conversations/:id/read`, Socket.IO (polling fallback) | yes | no (Redis is optional) | works |
| Conversation | Attach photo, view photo | Image messages | uploads routes | yes | no | works |
| Calendar | Month, Add to my calendar | Device calendar with permission | none | - | no | local |
| Search | Search loaded data, recents | - | none | - | no | local |
| Settings | Appearance, Security (Face ID), mileage rate, Log Out | Phone settings, `POST /auth/logout` | yes | no | works |
| Settings | Sign-in methods card (Link or Unlink Google and Apple) | Identity routes | `GET /me/identities`, `POST /me/identities/google`, `POST /me/identities/apple`, `DELETE /me/identities/:provider` | yes | Google and Apple (501) | hidden: the card shows only when a Google or Apple flag is on |
| Settings | Delete My Account | Deletes the account | `DELETE /me` | yes | no (the Apple revoke is server side, only for an Apple identity, and never fails the request) | works with email-only accounts |
| Settings | Change password, edit profile | - | `POST /me/password` exists, no screen uses it | yes | no | not in the app |
| Notification Settings | Permission card, Turn On, the switches, Send test notification | Push | `GET`/`PUT /me/notification-preferences`, `POST /me/push/test`, `POST`/`DELETE /push-tokens` | yes | push credentials in the build | hidden: the screen shows "No push notifications in this build" with Back to Settings; `EXPO_PUBLIC_PUSH_ENABLED=true` brings it back |
| (whole app) | Push explanation sheet and registration | Asks and registers this phone | `POST /push-tokens` | yes | push credentials | hidden: same flag, and any registration failure is swallowed |
| (whole app) | Crash reports | Sentry | none | - | Sentry DSN | nothing visible, off without `EXPO_PUBLIC_SENTRY_DSN` |

## Questions for Christian

1. **Forgot password.** The API has no reset route and no email sending, so someone who forgets their password can't get back in. Should the Login screen say "Forgot your password? Ask your landlord or contact support at ..." (no route needed), or leave it out until the API can send email?
2. **Stripe webhooks on the hosted server.** A bank payment only moves from processing to paid when Stripe's webhook reaches `/webhooks/stripe`. I can't see whether `STRIPE_WEBHOOK_SECRET`, `STRIPE_CONNECT_WEBHOOK_SECRET`, and `STRIPE_V2_WEBHOOK_SECRET` are set on the Lightsail box (they're secrets). If they aren't, test payments stay "processing" on Payment Record.
3. **Pay with bank account before the landlord onboards.** A tenant can't see whether their landlord has finished Stripe setup (that route is owner only), so the button always shows and explains itself after the tap. Keep it, or hide it until the API tells tenants (an API change)?
4. **The local `.env` and `eas update`.** `expo export` (which `eas update` runs) loads the local `.env`. If it holds real Google client ids from development, the published update shows the Google button while the server still answers 501. I didn't read `.env`. Please check that `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` there is empty or a `REPLACE_` value, or set it empty in the EAS `preview` environment.
