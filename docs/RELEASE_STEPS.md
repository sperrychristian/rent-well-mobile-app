# Release steps: Milestone 3 preview (Android APK and EAS Update)

These are the steps I run myself, from my own terminal. Nothing here was run by Claude.

**Status (Milestone 3):** done. The project is linked (`sperrychristian/rent-well-mobile`), the APK is built, the update is published on the `preview` channel, and the links are in App Access in `docs/sperry_project_guide.md`. The steps below are kept so I can repeat them for the next build or update.

## What's already set up in the repo

- **`eas.json`, `preview` profile:**
  - `distribution: "internal"` (installs straight on a phone)
  - `channel: "preview"`
  - `android.buildType: "apk"`
  - `env.EXPO_PUBLIC_API_BASE_URL: "https://api.rentwell.online"`
- **`eas.json`, `production` profile:** `channel: "production"`.
- **`app.json`:**
  - `runtimeVersion` is `{ "policy": "appVersion" }`, so every build and update for version 1.0.0 share a runtime. Native code changes need a new build and a version bump.
  - `android.package` is `com.rentwell.app`.
  - `expo.extra.eas.projectId` is the real project id, and `owner` is `sperrychristian`.
  - There's no `updates.url` in `app.json` on purpose. See the next point.
- **`app.config.js`** reads `app.json` and adds `updates.url = https://u.expo.dev/<project id>` by itself from the project id.
- **`expo-updates`** is installed.

## What `eas init` and `eas update:configure` will change

- **`eas init`** links the folder to a project on expo.dev and writes the real `expo.extra.eas.projectId` (a UUID) into the config. That's the only change I expect it to need here.
- **`eas update:configure`:**
  - According to the Expo docs, it sets `runtimeVersion` and `updates.url` in the app config, and the `channel` on the `preview` and `production` profiles in `eas.json`.
  - All of that is already in place: `runtimeVersion` is set, both channels are set, and `app.config.js` builds `updates.url` from the project id. So it should have little or nothing left to do.
  - Because the config is dynamic (`app.config.js`), it may say it can't edit the file and print what to add. If what it prints is `updates.url` with the same `https://u.expo.dev/<project id>`, nothing needs adding.
- **I couldn't verify** what `eas init` does when `app.json` already holds a placeholder id. Step 2 removes the placeholder first so it doesn't matter.

## Steps

1. **Log in.**
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest whoami
   ```
2. **Create and link the project.**
   - First, in `app.json`, delete the line `"projectId": "REPLACE_WITH_EAS_PROJECT_ID"` (leave `extra.eas` as `{}`).
   - Then run:
     ```bash
     npx eas-cli@latest init
     ```
   - Check that `app.json` now has a real UUID in `expo.extra.eas.projectId`.
   - `npx expo config --type public | grep -A2 updates` should show `url: 'https://u.expo.dev/<that id>'`.
   - The milestone test "the EAS project id is set" turns green.
3. **Configure updates.**
   ```bash
   npx eas-cli@latest update:configure
   ```
   - Run `git diff` afterwards and keep only what makes sense (see the section above).
4. **Build the Android APK.**
   ```bash
   npx eas-cli@latest build --platform android --profile preview
   ```
   - When it finishes, the build page has an **Install** button, a QR code, and the `.apk` download link.
   - Copy the link into `docs/sperry_project_guide.md` under App Access.
5. **Publish the update to the preview channel.**
   ```bash
   npx eas-cli@latest update --channel preview --message "Milestone 3" --environment preview
   ```
   - The Expo docs say `--environment` is required on SDK 55 and later.
   - `eas update` does **not** read the `env` block of a build profile in `eas.json`. It uses the variables of the EAS environment named in `--environment` (step 7 shows how to set them).
   - Copy the update link and its QR code into App Access in the guide.
6. **Check it on the phone.**
   - Install the APK from step 4 on an Android phone and open it.
     - The Welcome screen shows, and **Try the Demo > Demo as Landlord** works with no network.
     - Rotate the phone: the Dashboard switches to two columns.
     - Open Properties > a property > Property Overview: the map and the weather card show.
   - Updates on an installed preview build download in the background on launch and apply on the next launch. Force close and reopen the app up to two times after step 5 to get the update.
   - Log in with the sample Owner and Tenant accounts from the guide.
7. **Set the real API address** (once rent-well-api is deployed with https).
   - **For builds:** done, `build.preview.env.EXPO_PUBLIC_API_BASE_URL` in `eas.json` is `https://api.rentwell.online`. If the address ever changes, put the new `https://` address there and rebuild (step 4).
   - **For updates:** put the same value in the EAS `preview` environment so `eas update --environment preview` picks it up:
     ```bash
     npx eas-cli@latest env:set --name EXPO_PUBLIC_API_BASE_URL --value https://<real address> --environment preview --visibility plaintext
     ```
     Then publish again (step 5).
   - Release builds refuse a non-https address on purpose (`constants/config.js`), so a plain `http://` address shows a setup error instead of failing quietly.

## After that

- Put the new APK and update links in App Access in `docs/sperry_project_guide.md`, and regenerate the QR code: `npx --yes qrcode -o docs/screenshots/eas-update-qr.png "<update link>"`.
- Run the checks: `npx jest`, `npm run lint`, `npm run format:check`.
- Commit and push from my terminal.
