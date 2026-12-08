# API

Real mode talks to my own backend, **rent-well-api** (Express and Postgres, a sibling repo), hosted at
`https://api.rentwell.online`. The full route list, request and response shapes, and error codes are in
that repo's `API.md`, in the "Mobile app contract" section. Code comments here that say "docs/API.md"
or "API.md" mean that contract.

How the app uses it:

- `util/api.js` is the only place that calls `fetch` for the API: the Bearer token, 15 minute access
  tokens, one shared refresh on a 401 with a single-use refresh token, retries on GET, and one
  `ApiError` shape (status, code, message, field errors, request id).
- `util/data/` has one module per resource: work orders, messages, expenses, tenants and properties,
  leases, the ledger, reminders, reports, the session, sign-in methods, Stripe, push, and profile photos.
- `util/uploads.js` uploads photos with a presigned URL (`POST /uploads/sign`, then a `PUT` to storage)
  and reads them back with short-lived signed URLs (`GET /uploads/url`).
- `util/socket.js` gets live updates over Socket.IO, with polling when the socket can't connect.
- Every operation the app makes, with the screen that uses it, is in the Data Operations table in
  [sperry_project_guide.md](sperry_project_guide.md).
- The data model is in [data-model.md](data-model.md), with the diagram in [data-model.png](data-model.png).
- What the API enforces (roles, scoping, tokens) is in [SECURITY.md](SECURITY.md).
- Tests never need the server: `scripts/testing/fakeApi.js` is an in-memory stand-in at the fetch level.
