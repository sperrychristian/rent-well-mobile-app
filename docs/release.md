# Release: from my Mac to TestFlight and the App Store

My checklist for shipping Rent Well with EAS. Do the steps in order. Every command runs in the
`rent-well-mobile-app` folder unless it says otherwise.

## Why Expo Go isn't the main way to test anymore

Expo Go only has Expo's own native modules. Google sign in, Apple sign in, push notifications, and the
Stripe return links (`rentwell://`) all need native setup that only my own build has. So from now on I
test on a **dev build** (my own Expo Go, with my native modules) installed on my iPhone. Expo Go still
opens the demo, but the real account features won't all work there.

## 1. Apple Developer and App Store Connect

1. Enroll in the Apple Developer Program (paid, yearly) with my Apple ID.
2. Pick my real bundle identifier, like `com.<my name>.rentwell`. Then replace the placeholder
   `com.rentwell.app` in `app.json` (`ios.bundleIdentifier` and `android.package`) with it, and use the same
   one in Google Cloud's iOS client id and in the API's Apple audience.
3. In App Store Connect, My Apps, add a new app: platform iOS, name Rent Well, my bundle identifier, SKU
   `rentwell`. Copy its **Apple ID** number (App Information) into `eas.json`,
   `submit.production.ios.ascAppId`, in place of the placeholder.

## 2. Expo account and the EAS project

Log in to my Expo account:

```bash
npx eas-cli@latest login
```

Make the EAS project (it prints the project id):

```bash
npx eas-cli@latest init
```

Then put that id in `app.json`, `expo.extra.eas.projectId`, in place of `REPLACE_WITH_EAS_PROJECT_ID`
(if `init` didn't already). The real id turns on push and over-the-air updates.

Fill in the real values in `eas.json`: the staging and production API addresses (`https://`, no slash at
the end) and the two Google client ids. They're public config, not secrets. Secrets never go in `eas.json`.

If I want crash reports, I make a Sentry project and add its DSN to the profiles as
`EXPO_PUBLIC_SENTRY_DSN`. A DSN is public. Without it, crash reporting stays off.

## 3. The dev client on my iPhone

Register my iPhone with the Apple account (it shows a QR code to open on the phone):

```bash
npx eas-cli@latest device:create
```

Build the dev client. The first time, EAS asks to log in to Apple and makes the certificates, the
provisioning profile, and the push key. I say yes to each:

```bash
npx eas-cli@latest build --profile development --platform ios
```

Install it from the link EAS prints. Then start Metro on my Mac with a clean cache:

```bash
npx expo start -c --dev-client
```

Open the Rent Well dev app on the phone and pick my Mac. A new dev build is only needed when I add a
native package or change the native config (`app.json` plugins, permissions, the scheme).

For the iOS simulator there's a separate profile:

```bash
npx eas-cli@latest build --profile development-simulator --platform ios
```

## 4. A preview build (staging API)

An internal build that runs without Metro, against the staging API, for my registered phones:

```bash
npx eas-cli@latest build --profile preview --platform ios
```

## 5. TestFlight

Build for the store against the production API (the build number goes up on its own):

```bash
npx eas-cli@latest build --profile production --platform ios
```

Send it to App Store Connect:

```bash
npx eas-cli@latest submit --profile production --platform ios --latest
```

In App Store Connect, TestFlight, add myself (and anyone else) as an internal tester. Internal testing
doesn't need Apple's review. Install TestFlight on the iPhone and test the checklist in
`docs/PROGRESS.md` and the final report.

## 6. The App Store

1. Go through `docs/app-store.md` (privacy, review notes, screenshots, the reviewer's demo account).
2. In App Store Connect, pick the TestFlight build for the version, fill in the listing, and submit for
   review.

## 7. Over-the-air updates

A JavaScript-only fix (screens, text, styles, logic) can go out without a new build:

```bash
npx eas-cli@latest update --channel production --message "Fix the rent total on Home"
```

Use `preview` instead of `production` to send it to the preview builds first.

When an update is **not** allowed, and I need a new build and a new App Store review instead:

- I added, removed, or upgraded a package with native code (anything installed with `npx expo install`
  that has an iOS part).
- I changed `app.json` or `app.config.js` in a way that changes the native app: plugins, permissions and
  their usage strings, the scheme, the bundle identifier, the icon or splash.
- I changed `version` in `app.json`. The runtime version follows the app version (`runtimeVersion.policy`
  is `appVersion`), so a new version only gets updates made for it.
- The change would make the app do something different from what Apple reviewed (a new feature, not a fix).
