# Rent Well

A property management app for small landlords (1 to 10 units) who manage rentals on the side, and for
their tenants. One app, two roles:

- **Landlord (owner):** properties and tenants, work orders, rent and payments, expenses, leases, profit,
  documents, checklists, and messages with each tenant.
- **Tenant:** report a repair with photos, see rent due and pay it, message the landlord, see their lease.

It's my project for the Mobile Development course (React Native with Expo, plain JavaScript). The backend
is my own API, rent-well-api (Express and Postgres, a separate repo), hosted at `https://api.rentwell.online`.

**For grading, start with the project guide: [docs/sperry_project_guide.md](docs/sperry_project_guide.md).**
It has the APK and EAS Update links, the QR code, every screen, every data operation, the sample accounts,
and the requirements table.

## Backend

- Real mode talks only to rent-well-api (Express and Postgres on AWS) with plain `fetch` in `util/api.js`:
  Bearer tokens, 15 minute access tokens, single-use refresh tokens, and retries on GET.
- One module per resource in `util/data/`, photo uploads with presigned URLs in `util/uploads.js`, and live
  updates over Socket.IO in `util/socket.js`.
- The server owns every rule and balance. The API contract is summarized in [docs/API.md](docs/API.md),
  what it enforces in [docs/SECURITY.md](docs/SECURITY.md), and the tables in
  [docs/data-model.md](docs/data-model.md).
- Earlier milestones used Firebase. That code is only on the `milestone-2-firebase` and
  `assignment-12-auth` branches now.

## Features

- **Accounts:** email and password sign in, landlord and tenant sign up (tenants join with an invite
  code), 15 minute access tokens with single-use refresh tokens, the session kept in SecureStore, an
  optional Face ID or Touch ID lock, Sign-in methods and Delete My Account in Settings. Google and Apple
  sign in are built in but need a dev build (see Known limitations).
- **Properties and tenants:** add and edit properties, invite tenants by code (resend, revoke), move,
  assign, and end tenancies, read-only mode for former tenants, leases (set, edit, renew).
- **Work orders and expenses with photos:** list, filters, search, detail, status, priority, notes, contractor and
  estimate, a validated add and edit form, up to 10 photos per order, a receipt photo per expense, and a
  profile photo (all uploaded to the API).
- **Messaging:** a conversation per tenancy with photos, seen receipts, and unread badges. Live over
  Socket.IO, with an 8 second check on an open thread when the socket can't connect.
- **Rent ledger and reports:** rent schedules, charges, late fees, payments, "I Paid" claims the landlord
  confirms, refunds and voids, receipts, a month view of collected against expected, Profit with a Schedule E
  style tax summary, expenses, the mileage log, and the year-end report. Money is whole cents everywhere.
- **Stripe ACH payments (test mode):** landlords set up a Stripe Express account (Get paid), tenants pay rent
  by bank through Stripe Checkout. Balances always come from the server.
- **Push notifications:** a short explanation first, then the system prompt, per-type preferences in
  Settings, and a tap opens the right screen.
- **Native device features (Assignment 14):**
  - camera and photo library on work orders, expense receipts, and the profile photo (`expo-image-picker`)
  - location and maps for properties (`expo-location`, `react-native-maps`): pin a property, a map of every
    property, and a small map on Property Overview
- **Weather (Open-Meteo):** Property Overview shows the weather at a pinned property: now, wind, and five
  days (`util/weather.js`, `usePropertyWeather`, `WeatherCard`). No key needed. The demo shows a fixed
  made-up forecast and never goes online.
- **Also:** search, a calendar with "Add to my calendar", dark mode, documents, move-in and move-out
  checklists, rent reminders, a first-run setup checklist, and a demo tour.

## Demo mode and real mode

The Welcome screen picks the mode.

- **Demo mode** (Try the Demo, then Demo as Landlord or Demo as Tenant):
  - Fully local and offline: no account, no server, no network request from the app's data layer.
  - The providers in `store/` load sample data from the feature `data/` folders (like
    `features/tenants/data/sampleTenants.js` and `features/payments/data/sampleLedger.js`), and every action
    runs a local version of the server's rules (`demoTenants.js`, `demoLedger.js`, `demoLeases.js`).
  - Both sides share one set of data, so a request Sam (the demo tenant) sends shows up on the landlord side.
    The banner switches sides or exits.
  - Nothing is saved. Exiting the demo puts back whatever the phone had before.
- **Real mode** (Log In or Sign Up):
  - Every read and write goes to rent-well-api through `util/api.js` and the modules in `util/data/`.
  - The server owns every rule and balance.
  - A few things stay on the phone per account because the API has no routes for them yet: trips,
    documents, checklists, the mileage rate, budgets, and recurring expense rules.

## Tech stack

Versions from `package.json`:

| Piece | Package and version |
| --- | --- |
| Expo SDK 57 | `expo` ~57.0.34 |
| React Native | `react-native` 0.86.3, `react` 19.2.3 |
| Language | plain JavaScript (no TypeScript) |
| Navigation | `@react-navigation/native` ^7.5.0, `native-stack` ^7.20.0, `bottom-tabs` ^7.21.0, `drawer` ^7.14.4 |
| Live updates | `socket.io-client` ^4.8.4 |
| Camera and library | `expo-image-picker` ~57.0.22 |
| Location | `expo-location` ~57.0.24 |
| Maps | `react-native-maps` 1.27.2 |
| Files and uploads | `expo-file-system` ~57.0.7 |
| Session and storage | `expo-secure-store` ~57.0.4, `@react-native-async-storage/async-storage` 2.2.0 |
| Push | `expo-notifications` ~57.0.26 |
| Stripe pages | `expo-web-browser` ~57.0.3 |
| Crash reports | `@sentry/react-native` ~7.11.0 (only with a DSN) |
| Tests | `jest` ~29.7.0 with `jest-expo` ~57.0.6 |

## Project structure

```
App.js          fonts, the providers, and every screen registered on its navigator
components/     shared UI (ui/ is the design system, forms/ the form inputs, Auth/ the auth screens' parts)
constants/      theme.js (colors, type, spacing) and config.js (reads the .env values)
data/           older seed and option lists for work orders, expenses, and documents
docs/           the project guide, API and security notes, data model, design guide, release steps, the navigation diagram
features/       one folder per feature (screens/, components/, utils/, data/ inside each)
navigation/     navigationMap.js (every screen, its params and edges), header options, the hub router
screens/        index.js re-exports every screen
scripts/        drawing the icons and diagrams, and testing/fakeApi.js (the in-memory API for tests)
store/          the React Context providers (auth, work orders, tenants, ledger, messages, and more)
util/           the API client, the data modules in util/data/, uploads, sockets, push, helpers
assets/         icons, splash, and images
```

## Setup and run

```bash
npm install
cp .env.example .env
npx expo start -c --go
```

The `.env` file is git ignored. Its variables (see `.env.example`, which has placeholders only):

| Variable | What it is |
| --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | The rent-well-api address, no slash at the end. Release builds need https. |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Google Sign-In web client id. Blank hides the Google button. |
| `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` | Google Sign-In iOS client id. Blank hides the Google button. |
| `EXPO_PUBLIC_SENTRY_DSN` | Optional crash reporting. Blank turns it off. |

- `-c` clears Metro's cache, which is needed after changing `.env` or adding or renaming files.
- `--go` opens the project in Expo Go instead of a dev build.
- **Expo Go has to match SDK 57.** A newer Expo Go from the Play Store (or App Store) says the project
  is incompatible. Use the Expo Go version for SDK 57 (Expo's site lists the download for each SDK).
- The demo needs no `.env` and no server: tap Try the Demo.

## Connecting to the local API

Run rent-well-api on the Mac (see its README), then point the app at it.

- **Simulator on the same Mac:** `EXPO_PUBLIC_API_BASE_URL=http://localhost:4000`
- **A real phone:** `localhost` on a phone is the phone itself, so use the Mac's LAN address instead:
  1. Put the phone and the Mac on the same Wi-Fi.
  2. Find the Mac's address:

     ```bash
     ipconfig getifaddr en0
     ```

  3. Set `EXPO_PUBLIC_API_BASE_URL=http://<that address>:4000` in `.env`, and set the API's
     `PUBLIC_BASE_URL` to the same address (photo upload and download links are built from it).
  4. Restart with `npx expo start -c --go`.
- **If the phone still can't reach it:** some routers (school and guest networks especially) block traffic
  between devices. Turn on the phone's hotspot, join it from the Mac, run `ipconfig getifaddr en0` again
  (or check System Settings, Network, since the hotspot can be a different interface), and use that
  address.
- A quick check from the phone's browser: open `http://<that address>:4000/health`. If it doesn't load,
  the app can't reach it either.

## Native features and permissions

Each permission is asked for right before it's used, never at launch.

| Feature | Asks for | When | If denied | If canceled |
| --- | --- | --- | --- | --- |
| Take photo | Camera | Tapping Take photo | A note on the screen says why, the library and sending without a photo still work | Nothing happens |
| Choose from library | Photo library | Tapping Choose from library | A note says why, Take photo still works | Nothing happens |
| Use my current location | Location while using the app (never background) | Tapping Use my current location on the property form | A note says why, typing the address and saving still work | Not applicable |

- When the phone won't ask again (the second no, or it was turned off in Settings), the note adds an
  **Open Settings** button.
- **Find address on map** looks up the typed address instead, so it works without the location permission
  (it needs a connection). If nothing is found, the property still saves, just without a pin.
- The Properties Map shows the blue "you are here" dot only when location was already allowed. The map
  never asks.
- The iOS permission strings are in `app.json`. The expo-location plugin turns off the Always strings and
  background location.
- Where the code lives:
  - `util/photoPicker.js` (permission then picker, one plain result), `components/PermissionNotice.js`
  - `features/workOrders/components/WorkOrderPhotos.js`, `features/workOrders/screens/RequestDetailScreen.js`
  - `util/uploads.js` (the native file upload)
  - `features/tenants/utils/deviceLocation.js` (permission, GPS fix, geocoding, never throws) and
    `propertyLocation.js` (pure coordinate helpers)
  - `features/tenants/components/PropertyFormModal.js`, `screens/PropertiesMapScreen.js`,
    `screens/PropertyDetailScreen.js`
- The demo has three properties with real coordinates in Springfield, Illinois, so the map works offline
  (the map tiles themselves need a connection).

## Orientation support

- The app turns with the phone (`"orientation": "default"` in `app.json`). On iPad,
  `requireFullScreen` stays `false`, so Split View and Slide Over still work.
- `util/orientation.js` has `useIsLandscape()` (from `useWindowDimensions`, so the layout switches the
  moment the phone turns) and `modal_orientations`. Every sheet passes `modal_orientations` to its
  `Modal`, since on iOS a `Modal` only allows portrait unless it's told otherwise.
- In landscape the Dashboard and My Home put the hero and its notes side by side, with the rows in a 2
  column grid below (3 columns at 1000 points wide), from `util/orientation.js` and
  `components/ui/ResponsiveGrid.js`.
- Screens with content near the sides (the homes, the calendar, the map's property card, the drawer) add
  the left and right safe-area insets, so nothing sits under the notch. The tab bar and the headers get
  them from React Navigation.
- Every form (sign in, sign up, work order, expense, payment, lease, and the other sheets) is inside
  `components/forms/KeyboardAvoider.js` and a `ScrollView`, so a short landscape screen can still reach every
  field. Sheets with text fields use `components/ui/InlineSheet.js` instead of a native `Modal`, because on
  Android a form in a `Modal` window can't move out of the keyboard's way.
- `navigation/orientation.test.js` renders the real App in the demo at 800 by 360 and 390 by 844, opens
  the main screens on both sides, and checks which home layout is on.

## Stripe test mode

- Stripe runs in **test mode (sandbox) only**. No real money moves, and no Stripe key is in this repo (the
  secret key and webhook secrets live in the API's own env).
- Stripe's test bank details are in Stripe's own docs (search "Stripe test bank accounts" for ACH).
- Onboarding and Checkout open in an in-app browser sheet that's meant to close itself when Stripe sends
  the person back to a `rentwell://` link. **Those links can't return into Expo Go**, so in Expo Go close
  the browser sheet by hand when Stripe is done. The app then asks the server for the real status, so
  nothing depends on the link.
- When the API has no Stripe key, its Stripe routes answer `501 NOT_CONFIGURED` and manual rent tracking
  keeps working.

## Testing

```bash
npm test               # the whole suite once
npm run test:watch     # watch mode
npm run lint           # ESLint over the whole project
npm run format:check   # Prettier
```

- Over 100 test files (Jest with jest-expo). Tests sit next to the code they test (`name.test.js`).
- What they cover:
  - the pure rules: ledger math, lease and tenant rules, validation, search, calendar events, location helpers
  - the data layer against `scripts/testing/fakeApi.js`, an in-memory stand-in for rent-well-api at the
    fetch level, so no test needs a server
  - uploads, the photo picker, and the image fallback
  - the providers and screens rendered with React Native Testing Library
  - navigation: every screen registered, reachable, and with a way back, in both roles and both demo sides
  - the theme's color contrast (WCAG AA)
- Native modules (camera, location, maps, file system, notifications) are replaced by stand-ins in
  `jest.setup.js`.

## Known limitations

- **Built for Expo Go first.** Everything in the course features runs in Expo Go on SDK 57. A few things
  need a dev build (`eas build --profile development`). Release steps for the APK and EAS Update are in
  [docs/RELEASE_STEPS.md](docs/RELEASE_STEPS.md).
- **Push is a no-op in Expo Go** (and on a simulator). Settings, Notifications says so.
- **Google sign in is hidden in Expo Go.** Apple sign in is iOS only, and it can't finish in Expo Go
  because Apple's token is made for Expo Go's app id, not Rent Well's.
- **Stripe return links** (`rentwell://`) don't come back into Expo Go (see Stripe test mode).
- **Face ID** falls back to the passcode in Expo Go.
- **Android builds without a Google Maps key** show a list of the properties with Open in Maps instead of
  the map (`components/maps/SafeMap.js`). Release builds need an https API address.
- **Real-mode property pins** need rent-well-api's migration 019 (latitude and longitude).
- **On the phone only for now:** trips, documents and their files, checklists, the mileage rate, budgets,
  and recurring expense rules.

## Where to look next

- [docs/sperry_project_guide.md](docs/sperry_project_guide.md): the Milestone 3 project guide (start here)
- [docs/API.md](docs/API.md) and [docs/SECURITY.md](docs/SECURITY.md): the backend contract and what it enforces
- [docs/data-model.md](docs/data-model.md): the data model
- [docs/DESIGN.md](docs/DESIGN.md): the Hearth design system
- [docs/RELEASE_STEPS.md](docs/RELEASE_STEPS.md): building the APK and publishing EAS Updates

---

## Course assignments

### Navigation

**How to run:** `npm install`, then `npx expo start -c`, and open it in Expo Go or a simulator (the drawer uses `react-native-gesture-handler` and Reanimated, which Expo Go already includes). With no backend running, tap **Try the Demo**, then **Demo as Landlord** or **Demo as Tenant**. The tab bar is at the bottom, the menu button (top left) opens the drawer, and every detail screen has a back arrow.

**The structure:** a root native stack holds the signed-out screens, `Main` (a drawer), and every detail screen. The drawer's first screen is a bottom tab bar.

| Role | Tabs | Drawer |
| --- | --- | --- |
| Landlord | Home, Payments, Work Orders, Messages | Properties, Tenants, Leases, Expenses, Mileage Log, Profit, Documents, Checklists, Calendar, Settings |
| Tenant | My Home, Payments, Repairs, Messages | Past Requests, Calendar, Settings |

**The diagram** (one page with a swimlane per role, drawn from `navigation/navigationMap.js` with `npm run diagram`):
- image: [docs/navigation/navigation-diagram.png](docs/navigation/navigation-diagram.png)
- PDF: [docs/navigation/navigation-diagram.pdf](docs/navigation/navigation-diagram.pdf)
- The tab bar and the drawer are drawn as labeled groups, and every arrow into a detail screen is labeled with the id it passes.
- `docs/sperry_project_guide.md` has the full navigation guide (every screen, its params, and how to reach it).

![Navigation diagram](docs/navigation/navigation-diagram.png)

**Code:**
- `App.js` registers every screen on its navigator: `Stack.Screen`, `Drawer.Screen`, or `Tab.Screen`. The header titles and the shared styles for the stack, the tab bar, and the drawer are in `navigation/screenOptions.js`.
- `navigation/navigationMap.js` is the source of truth (each screen's `place`: auth, tab, drawer, or drill), and `navigation/hubRouter.js` lets any screen still navigate to a tab or drawer screen by name.
- Every screen is exported from `screens/index.js`. The files themselves live in `features/<feature>/screens/`.

**Screens** (the main ones, all 38 with their params and edges are in `navigation/navigationMap.js`). Every param is an id, never an object:

| Header title | Route | Who | Params |
| --- | --- | --- | --- |
| Welcome to Rent Well | `Welcome` | Signed out | none |
| Pick a Demo Role | `DemoChooser` | Signed out | none |
| Log In to Rent Well | `Login` | Signed out | none |
| Landlord Sign Up | `RegisterOwner` | Signed out | none |
| Tenant Sign Up | `RegisterTenant` | Signed out | none |
| Landlord Dashboard | `Dashboard` | Landlord | none |
| All Work Orders | `WorkOrders` | Landlord | `tenantId`, `propertyId` |
| Work Order | `WorkOrderDetail` | Landlord | `workOrderId` |
| Your Tenants | `Tenants` | Landlord | `propertyId` |
| Tenant Profile | `TenantDetail` | Landlord | `tenantId` |
| Lease and Documents | `TenantLease` | Landlord | `tenancyId` or `tenantId` |
| Leases | `Leases` | Landlord | none |
| Profit | `Profit` | Landlord | none |
| Your Properties | `Properties` | Landlord | none |
| Property Overview | `PropertyDetail` | Landlord | `propertyId` |
| Map of Your Properties | `PropertiesMap` | Landlord | none |
| Invite a New Tenant | `InviteTenant` | Landlord | none |
| Document Storage | `Documents` | Landlord | none |
| Condition Checklists | `Checklist` | Landlord | none |
| Checklist | `ChecklistDetail` | Landlord | `checklistId` |
| Property Expenses | `Expenses` | Landlord | `expenseId` |
| Mileage Log | `Mileage` | Landlord | none |
| Year-End Tax Report | `YearEndReport` | Landlord | `yearId` |
| My Home | `TenantHome` | Tenant | none |
| My Repair Requests | `MyRequests` | Tenant | none |
| Request | `RequestDetail` | Tenant | `workOrderId` |
| Past Repair Requests | `PastRequests` | Tenant | none |
| Add a Work Order (Edit Work Order when it has an id) | `NewWorkOrder` | Both | `workOrderId` (only when editing) |
| Message Inbox | `Messages` | Both | none |
| Conversation | `MessageThread` | Both | `conversationId` |
| Payments and Rent | `Payments` | Both | none |
| Rent Ledger | `TenantLedger` | Landlord | `tenancyId` |
| Payment Record | `PaymentDetail` | Both | `paymentId` |
| Settings and Profile | `Settings` | Both | none |
| Calendar | `Calendar` | Both | none |
| Search | `Search` | Both | none |

### Work order form

One validated form adds and edits a work order, built like the lecture's ManageExpense: `components/forms/Input.js`, `features/workOrders/components/WorkOrderForm.js`, and `features/workOrders/screens/NewWorkOrderScreen.js`, with the rules in `features/workOrders/utils/workOrderValidation.js`.

- The rules and their limits are in `workOrderValidation.js`, one rule per field.
- To try it: in the demo, open Work Orders and tap the add button (landlord), or Report an Issue (tenant). The pencil on a work order opens the same form to edit it.
- The tests: `features/workOrders/utils/workOrderValidation.test.js`, `features/workOrders/components/WorkOrderForm.test.js`, `features/workOrders/screens/NewWorkOrderScreen.test.js`, and `navigation/workOrderForm.test.js`

### Shared state

Work orders are the shared state. One `WorkOrdersProvider` (React Context, `store/WorkOrdersContext.js`) wraps the whole navigator in `App.js`, and every screen reads it with `useWorkOrders()`, so a status change on Work Order Detail shows at once on the Work Orders list, the Home subtitle, the tab badge, a tenant's profile, and the tenant's own Repairs list.

- Which screens change it and which show it: [docs/shared-state.md](docs/shared-state.md)
- The tests that prove it: `navigation/sharedState.test.js` (the real navigators), `store/apiProviders.test.js` and `navigation/apiFlows.test.js` (real mode against the fake API)

### Device audit: NewWorkOrderScreen

I audited the tenant "Report an Issue" screen (`features/workOrders/screens/NewWorkOrderScreen.js`, it was `screens/NewWorkOrderScreen.js` when I did the audit) on two device sizes and in two orientations, then fixed what broke.

**Devices tested:** iPhone 18 Pro and iPad (iOS simulator), portrait and landscape on each. The before and after screenshots are on the `assignment-final` tag.

1. **Safe area insets:** The app hid the navigation header then, so nothing kept the screen clear of the notch, status bar, or home indicator, and the title was pressed against the top. I used `useSafeAreaInsets` from `react-native-safe-area-context` and added each inset to the screen's normal padding. The top and bottom insets clear the status bar and home indicator, and the left and right insets keep content away from the notch in landscape.
2. **Keyboard handling:** The form was a plain `View`, so the keyboard could cover the Details field and the Submit button with no way to scroll to them. I wrapped the form in a `KeyboardAvoidingView` with a `ScrollView` inside, so the screen makes room for the keyboard and every field can be reached. `keyboardShouldPersistTaps="handled"` lets a tap on a chip or button work on the first try while the keyboard is open.
3. **Layout with useWindowDimensions:** On the iPad the form stretched edge to edge, and in landscape on the iPhone 18 Pro the photo preview took up most of the short screen. I capped the form at 600 wide and centered it so it reads like a phone layout on a tablet. I used `useWindowDimensions` to check whether the screen is wider than it is tall, and in that case the photo preview shrinks from 160 to 120 tall.
4. **Platform.OS:** I used `Platform.OS` for the `KeyboardAvoidingView` behavior. iOS does not resize the app when the keyboard opens, so it needs `padding`, while Android already moves the content up on its own, so the behavior is left unset there (this follows the Expo keyboard handling guide).
5. **Other changes:** Before these three fixes, I made two smaller changes: a first version of the top inset fix for the title, and a fix for the property chip row, which was stretching to fill the spare height and making the chips too tall (setting `flexGrow: 0` on it keeps it only as tall as the chips).

### Earlier backend: Firebase (milestone 2 and Assignment 12)

Before the Express API, real mode used the Firebase Realtime Database over REST and Firebase Auth. That
code lives only on the `milestone-2-firebase` and `assignment-12-auth` branches now (with their
write-ups).
