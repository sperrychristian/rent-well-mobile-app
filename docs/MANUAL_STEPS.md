# Manual steps

Things only I can do (accounts, dashboards, a real phone), in the order I should do them. The app is
built against the documented contract for each one, so nothing here blocks the code.

## 1. Before real users: the API's file storage

The API stores uploads on its own disk in dev (`storage` driver `local`). Before production I set its
storage driver to S3 (bucket, region, and an IAM role for the server) in rent-well-api's config, so photos
survive a redeploy. The app doesn't change, it uses whatever upload url the server signs.

## 2. API routes the app would use if they existed

These aren't blockers, the app hides or works around each one:

- a password reset route (no Forgot Password link until then)
- `DELETE /work-orders/:id` (no Delete button in real mode)
- routes for trips, documents, checklists, the mileage rate, and budgets (they stay on the phone)
- `preferredDate` on work orders (the date picker is demo only)
