# Manual steps

Things only I can do (accounts, dashboards, a real phone), in the order I should do them. The app is
built against the documented contract for each one, so nothing here blocks the code.

## The order to do them in

The sections below are numbered in the order they came up while building. This is the order to do them:

1. Section 3: my local `.env` (API address), restart Metro with a clean cache.
2. Section 10, steps 1 to 4: Apple Developer enrollment, my own bundle identifier, the App Store Connect
   record, `eas login` and `eas init`, then the real values in `eas.json`.
3. Section 4: the Google Cloud client ids (they need my bundle identifier).
4. Section 5: Sign in with Apple on my App ID.
5. Section 6: the Google and Apple settings on rent-well-api.
6. Section 8, steps 1 to 6: Stripe in test mode and its settings on rent-well-api.
7. Section 9, steps 2 and 3: the push key (say yes during the first build) and `PUSH_JOB` on the API.
8. Section 10, steps 5 and 6: register my iPhone and build the dev client (sections 7 and 9 step 1 explain
   why), plus Sentry if I want it.
9. Test on the iPhone: section 8 step 7 (Stripe), section 9 step 4 (push), and the checklist in the
   final report.
10. Section 1: S3 storage on the API before real users.
11. Section 11: the App Store submission, and section 8 step 8 (Stripe live mode) when I'm ready for real money.
12. Section 2 stays a wish list for the API.
13. Section 12: Assignment 14 on a phone (and the Google Maps key before an Android dev build).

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

## 6. rent-well-api: Google and Apple settings on the server

The API has the Phase 3 routes now. Each provider answers `501 NOT_CONFIGURED` until the server has its
settings (the Google client ids, the Apple bundle id and key), which its own docs list. Until then the
app shows "That sign in option isn't set up on the server yet."

## 7. Social sign in needs a dev build

Google and Apple sign in don't work in Expo Go. I test them on a development build (Phase 6 writes the
steps in `docs/release.md`).

## 8. Stripe: test mode first

1. Make a Stripe account and stay in **test mode**.
2. Turn on **Connect** with **Express** accounts (Connect settings), with the US and individuals allowed,
   and turn on the **ACH Direct Debit** payment method (the "US bank account" method).
3. In Connect branding, set the platform name (Rent Well) and icon, since owners see them during onboarding.
4. Add two webhook endpoints that point at the API, and copy each signing secret into the API's env (never
   into this repo):
   - `https://<api host>/webhooks/stripe` (account events) into `STRIPE_WEBHOOK_SECRET`
   - `https://<api host>/webhooks/stripe/connect` (connected account events) into
     `STRIPE_CONNECT_WEBHOOK_SECRET`
   The event lists are in rent-well-api's API.md (Webhooks).
5. Put the test secret key in the API's env as `STRIPE_SECRET_KEY`.
6. The return links the API sends Stripe have to match the app's `rentwell` scheme. These are the API's
   defaults, so I only set them if I change the scheme:

```
STRIPE_RETURN_URL=rentwell://stripe/return
STRIPE_REFRESH_URL=rentwell://stripe/refresh
STRIPE_CHECKOUT_RETURN_URL=rentwell://payments/checkout
```

7. Test on a dev build (the `rentwell://` links don't come back into Expo Go): onboard a landlord with
   Stripe's test data, then pay as a tenant with Stripe's test bank account. Stripe's docs list the test
   account numbers that succeed, fail, and get returned.
8. Live mode later: switch the API to the live key and live webhook secrets, and finish Stripe's platform
   review. Rent payments don't use Apple's in-app purchase, since they pay for a real-world service
   (Phase 6 notes this for App Review).

## 9. Push notifications

1. Push needs the EAS project id (Phase 6 has `npx eas init`) and a dev or store build on a real iPhone.
   Expo Go and the simulator don't get pushes, and the app says so in Settings, Notifications.
2. EAS sets up the Apple push key the first time I build with push. When `eas build` asks to generate a
   push key, I say yes (or I upload one from the Apple Developer portal, Keys, Apple Push Notifications).
3. On the rent-well-api server, `PUSH_JOB` stays on (the default) so held quiet-hours pushes go out at 8am.
   If the API uses an Expo access token for sending, it goes in the API's env, never in the app.
4. To test on the iPhone: sign in, tap Turn On, then Settings, Notifications, Send test notification. Then
   try a message from the other role with the app open, in the background, and closed.

## 10. Release setup (details in docs/release.md)

1. Apple Developer Program enrollment, then my own bundle identifier in `app.json` in place of
   `com.rentwell.app` (both `ios.bundleIdentifier` and `android.package`). Use the same id for the Google iOS
   client id (step 4) and the API's Apple audience (step 6).
2. App Store Connect: make the app record, put its Apple ID number in `eas.json` as `ascAppId`.
3. Expo: `npx eas-cli@latest login`, then `npx eas-cli@latest init`, and put the project id in `app.json`
   (`extra.eas.projectId`).
4. Fill in `eas.json`: the staging and production API addresses and the two Google client ids.
5. Register my iPhone (`npx eas-cli@latest device:create`) and build the dev client
   (`npx eas-cli@latest build --profile development --platform ios`). Say yes to the push key.
6. Optional: a Sentry project, its DSN as `EXPO_PUBLIC_SENTRY_DSN` in the profiles. Readable stack traces
   later need the Sentry config plugin and a `SENTRY_AUTH_TOKEN` EAS secret (never in git).

## 11. App Store submission (details in docs/app-store.md)

1. Replace the template text on the API's `/privacy`, `/terms`, and `/support` pages and have it reviewed.
2. Answer App Privacy from the table in `docs/app-store.md`, after checking it.
3. Seed a reviewer landlord and tenant, put their credentials only in App Store Connect.
4. Screenshots, age rating, review notes, then submit.


## 12. Assignment 14: camera and maps on a phone

1. rent-well-api needs its property coordinates change (migration 019) running before real mode can save
   a pin: `npm run migrate` in the API folder, then restart it. Until then the API ignores or rejects the
   two fields, and the demo still works.
2. Test in Expo Go on my iPhone with the steps in the final report (the camera can't be tested in the
   Simulator). Record the video from the shot list in `docs/ASSIGNMENT_14.md`.
3. Only for an Android dev build: make a Google Maps SDK for Android key in Google Cloud, restricted to the
   app's package and signing certificate, and add it as `android.config.googleMaps.apiKey` through
   `app.config.js` from an environment variable (never committed). iOS uses Apple Maps and needs no key.
   Expo Go needs nothing.
4. Before an iOS dev build, run `npx expo prebuild --clean` (or just build with EAS) so the new camera,
   photo, and location strings in `app.json` reach the Info.plist.
