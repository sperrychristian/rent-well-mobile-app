# Rent Well data model (rent-well-api)

Since the Express API move, real mode keeps its data in `rent-well-api` (Express and Postgres, deployed
on AWS). The app only ever talks to it through the routes in that repo's `API.md`, with plain `fetch`
in `util/api.js`. One module per resource in `util/data/` wraps the routes, and the store providers in
`store/` call those modules. Demo mode never touches any of this, it runs on the sample data in memory.

The Firebase version of this file (the flat Realtime Database tree, `authLinks`, push ids, the rent
catch-up with conditional PUTs) lives on the `milestone-2-firebase` and `assignment-12-auth` branches.

![Data model diagram](data-model.png)

The diagram is drawn from `scripts/dataModel.mjs` with `npm run data-model`, so it always matches the
list below. ([SVG version](data-model.svg))

## Design rules

- **The server owns the rules.** Who can see what, the move and end rules, invite codes, lease status,
  rent and late fee billing (the server's ledger job), every balance, the reminder window, and the
  profit and tax reports all happen on the server. The phone shows what comes back and never recomputes
  a real balance. The pure ledger and tenant rule functions stay in the app for the demo only.
- **Scoped by the token.** Every request sends `Authorization: Bearer <access token>`. The server
  scopes every list to that account, so the app never filters by owner.
- **camelCase JSON, mapped once.** The API's shapes are mapped to the app's snake_case shapes in one
  place per feature (`fromApiWorkOrder`, `fromApiTenant`, `fromApiLedger`, `fromApiExpense`,
  `fromApiLease`, `fromApiProfitReport`), so the screens didn't change.
- **Money is integer cents** (`amountCents`) everywhere except the work order `estimate`, which the API
  keeps in dollars.
- **Dates** are `YYYY-MM-DD` text (`dueOn`, `paidOn`, `spentOn`), moments are ISO timestamps.
- **Ids are UUIDs** made by the server.
- **Idempotent writes where money moves.** A payment carries an `idempotencyKey` made per Save tap,
  and the expense import carries a `clientId` per row, so a retry never doubles anything.

## Resources

| Resource       | Read with                                 | Written with                                                                 |
| -------------- | ----------------------------------------- | ---------------------------------------------------------------------------- |
| User           | `GET /me`                                 | `POST /auth/register-owner`, `/auth/register-tenant`                         |
| Property       | `GET /properties`                         | `POST /properties`, `PATCH /properties/:id`, `DELETE /properties/:id`        |
| Invite         | `GET /invites`                            | `POST /invites`, `/invites/:id/revoke`, `/invites/:id/resend`                |
| Tenant         | `GET /tenants`, `GET /tenants/:id`        | (through tenancies)                                                          |
| Tenancy        | inside a tenant, and `GET /me` (tenant)   | `POST /tenancies`, `/tenancies/:id/move`, `/tenancies/:id/end`               |
| Lease          | `GET /tenancies/:id/lease`                | `PUT /tenancies/:id/lease`, `POST /tenancies/:id/lease/renew`                |
| Work order     | `GET /work-orders`, `/work-orders/:id`    | `POST /work-orders`, `PATCH /work-orders/:id` (no delete route)              |
| Ledger         | `GET /tenancies/:id/ledger`, `/me/ledger` | rent schedule `PUT`, charges `POST`, payments `POST`, confirm, reject, void  |
| Month summary  | `GET /ledger/summary?month=`              |                                                                              |
| Expense        | `GET /expenses`                           | `POST`, `PATCH`, `DELETE /expenses/:id`, `POST /expenses/import`             |
| Reports        | `GET /reports/profit`, `/tax-summary`     |                                                                              |
| Reminder       | `GET /tenancies/:id/reminders(/preview)`  | `POST /tenancies/:id/reminders` (also posts the message)                     |
| Conversation   | `GET /conversations`                      | `POST /conversations/:id/read`                                               |
| Message        | `GET /conversations/:id/messages`         | `POST /conversations/:id/messages`                                           |
| Push token     |                                           | `POST /push-tokens` (token, platform, timeZone), `DELETE /push-tokens`       |
| Notification preferences | `GET /me/notification-preferences` | `PUT /me/notification-preferences` (partial), `POST /me/push/test`   |
| Sign-in method | `GET /me/identities`                      | `POST /auth/google`, `/auth/apple`, `/auth/social/complete`, `POST` and `DELETE /me/identities/:provider` |
| Account        |                                           | `DELETE /me` (account deletion)                                              |
| Stripe account | `GET /me/stripe/account`                  | `POST /me/stripe/account`, `/me/stripe/account/link`, `GET /me/stripe/dashboard-link` |
| Bank payment   | inside the ledger, `GET /payments/:id`    | `POST /me/payments` with `method: stripe_ach` and an `idempotencyKey`, then Stripe Checkout |
| Upload         | `GET /uploads/url?key=` (signed link)     | `POST /uploads/sign` (presigned), then the file goes straight to storage    |

## On the phone

The API has no routes for these, so they live in AsyncStorage, saved per account (`storageKey` adds
`_<user id>`), the way they did before Firebase:

- `rent_well_extras_<user id>`: trips, the mileage rate, budgets, recurring rules
- `rent_well_documents_<user id>`: document records (files in `documents/` in the document directory)
- `rent_well_checklists_<user id>`: move-in and move-out checklists (photos in `checklist_photos/`)
- `rent_well_push_asked_<user id>`: whether the notification explanation was already shown

A brand-new account starts with these empty. The signed-in session is in SecureStore
(`rent_well_auth_session`, AsyncStorage on web and in tests). The last work orders, ledgers, and
expenses from the server are cached per account so a screen isn't empty offline.

## Tests

`scripts/testing/fakeApi.js` is an in-memory stand-in for the API that the Jest tests point the app at.
It answers the same routes with the same shapes and runs the demo's own rule functions, so a change
made through it follows the server's rules. It never ships in the app.
