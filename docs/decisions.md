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
