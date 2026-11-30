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
