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

## 3. My local .env

My `.env` still has the old Firebase values. I add the API address (and can delete the Firebase lines):

```
EXPO_PUBLIC_API_BASE_URL=http://localhost:4000
```

Then I restart Metro with a clean cache:

```bash
npx expo start -c
```

## 4. Google Cloud: OAuth client ids for Sign in with Google

1. In Google Cloud Console, create (or pick) a project for Rent Well and set up the OAuth consent screen
   (app name, support email, the privacy policy url from the API's `/privacy` page).
2. Create an OAuth client id of type **iOS** with my real bundle identifier (Phase 6 sets the placeholder
   `com.rentwell.app`, I change it to mine first).
3. Create an OAuth client id of type **Web application**. The API checks ID tokens against this one.
4. Put both in `.env` and in each EAS profile (they're public, not secrets):

```
EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=<web client id>
EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<ios client id>
```

5. Give the rent-well-api server the web client id (its Google audience setting) when its
   `/auth/google` route is built.

## 5. Apple: Sign in with Apple

1. In the Apple Developer portal, turn on the **Sign in with Apple** capability for my App ID. EAS can do
   this when it builds, since `ios.usesAppleSignIn` is true in app.json.
2. Give the rent-well-api server my bundle identifier as the Apple audience, so it accepts the
   identity tokens. If the API should revoke tokens on account deletion, it also needs a Sign in with Apple
   key (Key ID, Team ID, and the .p8 file). That's a server secret, never in this repo.

## 6. rent-well-api: the routes Phase 3 expects

The app calls these from the contract summary in `docs/BUILD_PROMPT.md`, the API doesn't have them yet:
`POST /auth/google`, `POST /auth/apple`, `POST /auth/social/complete`, `GET /me/identities`,
`POST /me/identities/google`, `POST /me/identities/apple`, `DELETE /me/identities/:provider`, `DELETE /me`.
Until they exist, the buttons show (when the client ids are set) but answer with the server's not found
message, so I leave the Google ids unset until the server side is done.

## 7. Social sign in needs a dev build

Google and Apple sign in don't work in Expo Go. I test them on a development build (Phase 6 writes the
steps in `docs/release.md`).
