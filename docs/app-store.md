# App Store review checklist

> **Needs my review.** Claude drafted this from what the code does. I have to check the wording, the
> privacy answers, and the legal pages myself before submitting. Nothing here is legal advice.

## Links

- Privacy policy URL: `https://<my production API>/privacy`
- Support URL: `https://<my production API>/support`
- Terms (optional in the listing): `https://<my production API>/terms`

The API serves these pages, and each one still shows a "needs legal review" banner. I replace the text
before submitting.

## App Privacy answers (App Store Connect, App Privacy)

Tracking: **No.** No ads, no tracking across other companies' apps or websites, no data brokers.

Data the app collects and links to the account (used for App Functionality only):

| Apple's category | What exactly | Why |
| --- | --- | --- |
| Contact Info: Name | the account name | shown to the landlord or tenant |
| Contact Info: Email Address | the sign in email (or Apple's Hide My Email relay) | sign in, support |
| User Content: Other User Content | messages, work order titles, descriptions, and notes | the features themselves |
| User Content: Photos or Videos | photos added to work orders, messages, and payment receipts | the features themselves |
| Financial Info: Other Financial Info | rent charges, payments, and expenses typed in the app | the rent ledger and profit |
| Financial Info: Payment Info | **No.** Bank details go to Stripe in Stripe's own page, the app never sees them | |
| Identifiers: User ID | the account id, and the Google or Apple account id when linked | sign in |
| Identifiers: Device ID | **No.** (The Expo push token isn't a device id for Apple's purposes, but I check this again) | |
| Diagnostics: Crash Data | only if `EXPO_PUBLIC_SENTRY_DSN` is set: the crash, with only the account id attached | fixing crashes |
| Other Data | the phone's time zone, sent with the push token | quiet hours for notifications |

Not collected: location, contacts, browsing history, search history, health, audio, purchases.
Documents, checklists, the mileage log, budgets, and calendar events stay on the phone and aren't sent to
the server. Calendar access is only used to add events when I tap "Add to my calendar".

## Reviewer demo account

Apple needs a way in. The app's Demo mode works with no account, but the reviewer should also see a real
account:

1. Seed a landlord and a tenant on the production (or staging) API.
2. Put their emails and passwords in App Store Connect, App Review Information, Sign-in required. **Never
   commit them** or put them in this file.
3. In the notes, say the tenant account belongs to the landlord's property, so both sides can be tried.

## Things Apple checks

- **Account deletion:** done. Settings, Delete My Account deletes the account on the server
  (`DELETE /me`) and everything saved for it on the phone.
- **Sign in with Apple:** offered next to Google on iOS, as Apple requires when another social sign in
  is offered.
- **Rent payments and in-app purchase:** rent is paid by bank (ACH) through Stripe, not with in-app
  purchase, because it pays for a real-world service (housing) between a tenant and a landlord, which
  Apple's guideline 3.1.3(e) and 3.1.5 allow outside in-app purchase. No digital goods are sold.
- **Permissions:** every usage string says when the app uses it (Face ID, camera, photos, calendar,
  notifications are asked only after an in-app explanation).
- **Demo mode:** works offline with sample data, so the reviewer can see everything even if the API is
  down.
- **Export compliance:** `usesNonExemptEncryption` is false (only standard HTTPS).

## Screenshots

Upload at least the required sizes (App Store Connect shows the current list):

- iPhone 6.9 inch display (1320 x 2868 or 1290 x 2796), required.
- iPhone 6.5 inch display (1284 x 2778 or 1242 x 2688), if App Store Connect still asks.
- iPad 13 inch (2064 x 2752 or 2048 x 2732), because `supportsTablet` is true. Or turn tablet support off.

Good shots: the landlord home, Payments and Rent, a work order, a message thread, the tenant home, and
Pay with bank account.

## Age rating

Answer "None" to every content question. Rent Well has user-made content (messages) only between a
landlord and their own tenants, not public. The rating should come out 4+.

## Review notes (draft, I edit before sending)

> Rent Well helps small landlords and their tenants with rent, repairs, leases, and messages.
>
> You can try everything without an account: on the first screen tap Try the Demo, then pick Landlord or
> Tenant. The demo is offline sample data.
>
> To see a real account, sign in with the landlord or tenant account in the sign-in fields above. The
> tenant rents from the landlord, so messages and repair requests show on both sides.
>
> Rent is paid by bank transfer (ACH) through Stripe for a real-world service (housing), so it doesn't use
> in-app purchase. [If this build still uses Stripe's test mode, say so here.]
>
> Accounts can be deleted in Settings, Delete My Account.
