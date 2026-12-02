# Assignment 14: Native Device Features

## 1. Submission paragraph

I added two native device features to Rent Well: the camera and photo library (expo-image-picker) and
location with maps (expo-location and react-native-maps). They fit a property management app because a
tenant or landlord can snap a photo of a leak right on the work order, and a landlord can pin each rental
with the phone's location and then see every property on one map. Both features use real app data: photos
upload to the work order and show on it, and the pins are the property's saved latitude and longitude,
in real mode and in the offline demo. Each permission is asked for right before it's used, and if someone
says no the screen shows a short note explaining why the app wants it, with an Open Settings button once
the phone won't ask again. The rest of the screen keeps working, so they can still choose a photo from the
library or type the address and save, and closing the camera or picker just does nothing.

## 2. Screen recording shot list (1 to 2 minutes)

Record in Expo Go on a phone (the camera does not work in the Simulator). Start with location and camera
set to "Ask" for Expo Go.

| Time | Shot | What to point out |
| --- | --- | --- |
| 0:00 to 0:10 | Welcome, Try the Demo, Demo as Landlord | The demo runs offline with sample data |
| 0:10 to 0:30 | Drawer, Properties, tap Properties Map | Three pins in Springfield, IL, fit on screen |
| 0:30 to 0:40 | Tap the 48 Cedar Ave pin, then Open Property | The card shows name and address, Open Property goes to Property Overview with its small map |
| 0:40 to 1:00 | Back to Properties, Add Property, type a name, tap Use my current location, allow | The system prompt appears only now, the pin label fills in, and the empty address is suggested |
| 1:00 to 1:10 | Save, open Properties Map | The new property is a fourth pin |
| 1:10 to 1:30 | Work Orders tab, Add, tap Take photo, allow, take a picture | The camera prompt appears only now, the photo shows on the form |
| 1:30 to 1:45 | Save the work order, open it | The photo is on the work order |
| 1:45 to 2:00 | Add another work order, tap Choose from library, then close the picker | Nothing happens on cancel, no error |

If there's time, show the same map in real mode (signed in as a landlord) to prove the pins come from the
API.

## 3. Denied permission walkthrough

1. On the phone: Settings, Expo Go (or Rent Well in a dev build), set Camera to off and Location to Never.
2. Open the app, Demo as Landlord, Work Orders, Add.
3. Tap Take photo. No camera opens. A note under the buttons says Rent Well needs the camera to take a
   photo of the problem and that I can still choose from the library or send without a photo. Because the
   phone won't ask again, the note has an Open Settings button, which opens the app's page in Settings.
4. Tap Choose from library. The library still works, so the form isn't stuck.
5. Go to Properties, Add Property, tap Use my current location. A note says location is off for Rent Well,
   explains it's only used to pin the property, and offers Open Settings.
6. Type a name and an address and tap Save. The property saves without a pin. Properties Map then says
   "3 of 4 properties are on the map" and explains how to add a location.
7. Optional: with Location still off, edit the property and tap Find address on map. That uses the typed
   address instead of the phone's location, so it works without the permission (it needs a connection). If
   the address can't be found, it says so and the property still saves.
8. Turn the permissions back on with Open Settings and repeat to show the working path.

On a fresh install (or after resetting permissions), the first no only shows the note without Open
Settings, because the phone can still ask again next time.

## 4. Pre-submission checklist

- [ ] `git status` is clean and `git ls-files | grep -E '(^|/)\.env$'` prints nothing (only `.env.example`
      is tracked, and it has placeholders).
- [ ] `git grep -nE 'sk_(live|test)_[A-Za-z0-9]{8}|whsec_[A-Za-z0-9]{8}|rk_live_[A-Za-z0-9]{8}'`
      prints nothing (the pattern needs real key characters, so this line doesn't match itself).
- [ ] `npm test` passes (1040 tests in 89 suites when this was written).
- [ ] `npm run lint` shows no new errors (2 older errors in PushManager and NotificationsScreen were there
      before this assignment).
- [ ] `npx expo start -c`, open in Expo Go, and run the demo: the Properties Map, Use my current location,
      Take photo, and Choose from library all work.
- [ ] The recording and screenshots are saved outside the repo or in `docs/screenshots/`.
- [ ] Make the zip from tracked files only, so `node_modules`, `.env`, and `.git` are left out:

```bash
git archive --format=zip -o ../rent-well-mobile-app-a14.zip HEAD
unzip -l ../rent-well-mobile-app-a14.zip | grep -E 'node_modules|(^|/)\.env$' || echo "clean"
```

If I ever zip the folder by hand instead:

```bash
cd ..
zip -r rent-well-mobile-app-a14.zip rent-well-mobile-app -x "rent-well-mobile-app/node_modules/*" \
  "rent-well-mobile-app/.git/*" "rent-well-mobile-app/.env" "rent-well-mobile-app/.expo/*"
```

## Where the code is

- Camera and library: `util/photoPicker.js`, `components/PermissionNotice.js`,
  `features/workOrders/components/WorkOrderPhotos.js`, `features/workOrders/screens/RequestDetailScreen.js`.
- Location and maps: `features/tenants/utils/propertyLocation.js` (pure),
  `features/tenants/utils/deviceLocation.js`, `features/tenants/components/PropertyFormModal.js`,
  `features/tenants/screens/PropertiesMapScreen.js`, `features/tenants/screens/PropertyDetailScreen.js`.
- Data: `util/data/tenants.js` (`createProperty` sends the pair), `fromApiProperty` in `tenantHelpers.js`,
  `demoTenants.js` (the demo's both-or-neither rule), `features/tenants/data/sampleTenants.js` (seeded pins).
- Tests: `util/photoPicker.test.js`, `features/workOrders/components/WorkOrderPhotos.test.js`,
  `features/tenants/utils/propertyLocation.test.js`, `deviceLocation.test.js`, `propertyCoordinates.test.js`,
  `features/tenants/components/PropertyFormModal.test.js`, `navigation/deviceFeatures.test.js`.
