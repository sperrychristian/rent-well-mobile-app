# Rent Well design system: Hearth

The Hearth look is on branch `hearth-redesign`. It should feel refined, calm, and warm, more like a quiet magazine than a tech dashboard:
- fewer boxes and more whitespace
- big, confident numbers
- hairlines instead of cards
- plain text rows with simple line icons

Everything comes from `constants/theme.js` and `components/ui/`. `CLAUDE.md` has the short version, and this is the full guide. It replaces the indigo fintech look. The token names stayed the same, so older styles pick up the new colors.

| Welcome | Landlord overview | Tenant overview |
| --- | --- | --- |
| ![Welcome](screenshots/welcome.png) | ![Dashboard](screenshots/dashboard.png) | ![Tenant home](screenshots/tenant_home.png) |

## Look and feel

- **Paper and ink:** a warm paper background (`#F7F3EC`) with ink text (`#2A2520`) and a warm muted gray for secondary text (`#6B6259`).
- **Two accent colors only:**
  - Forest green (`#2F5D4A`) is for actions, links, progress, and good news.
  - Terracotta (`#A8442A`) is for anything overdue or urgent.
  - A warm amber (`#83560F`) is for "waiting" states.
- **No cards around lists:** rows sit on the paper with a 1pt hairline (`#E4DCCF`) on top of each row and under the last one.
- **One box type:** sheets and pop-ups are white with 12 corners. They're the only things with a shadow.
- **Big numbers in Fraunces:** a hero is 58 and a secondary figure is 30. Everything else is DM Sans.
- **Line icons only:** Ionicons outline at 24 in rows. There are no icon circles, tinted squares, or pills behind anything.
- **Spacing:** 24 of side padding on a screen, rows at least 64 tall, and a 4 point grid.

## Tokens (`constants/theme.js`)

### Colors

| Token | Hex | Use |
| --- | --- | --- |
| `background` | `#F7F3EC` | the page and the header bar |
| `surface`, `surface_sunken` | `#FFFFFF` | inputs, sheets, pop-ups |
| `surface_raised` | `#F1EBE0` | pressed rows and buttons |
| `text`, `title` | `#2A2520` | ink |
| `text_muted` | `#6B6259` | labels, subtitles, captions, chevrons |
| `hairline`, `border` | `#E4DCCF` | row lines, input edges |
| `border_strong` | `#CFC4B2` | the outline on secondary buttons and chips |
| `cta`, `primary`, `success`, `success_text`, `focus` | `#2F5D4A` | forest green |
| `cta_pressed` | `#244A3A` | a pressed primary button |
| `danger`, `danger_text`, `priority_emergency` | `#A8442A` | terracotta |
| `warning_text` | `#83560F` | warm amber words ("Waiting for confirmation") |
| `info_text`, `accent_text` | `#3E5C76`, `#6B4E71` | quiet slate and plum, for the rare extra state |
| `toast_background` | `#2A2520` | the toast pill |
| the `_tint` colors | warm, very light | the quiet banners (offline, overdue) |

Contrast is AA (at least 4.5 to 1) for every pairing:
- `text` on `background` is 13.7, and `text_muted` is 5.4.
- Green is 6.8 on the paper, terracotta 5.4, and amber 5.75.
- White on green is 7.5.

`constants/theme.test.js`, `components/ui/stylePairs.test.js`, and `components/ui/hearth.test.js` check every pair.

### Type (`TYPE`)

| Name | Font | Size / line | Use |
| --- | --- | --- | --- |
| `hero` | Fraunces 400 | 58 / 66 | the one big number at the top of a screen |
| `number` | Fraunces 400 | 30 / 38 | secondary figures (KPI figures) |
| `name` | Fraunces 500 | 30 / 38 | a person or property at the top of a detail screen |
| `display`, `figure` | Fraunces 400 | 32, 36 | page totals, invite codes |
| `title` | Fraunces 500 | 24 / 30 | greetings |
| `empty_title` | Fraunces 500 | 22 / 28 | empty states |
| `wordmark` | Fraunces 500 | 22 / 28 | "Rent Well" (bigger on Welcome) |
| `heading` | DM Sans 600 | 17 / 24 | header titles, form titles |
| `subheading` | DM Sans 500 | 17 / 24 | row titles, amounts in rows |
| `body` | DM Sans 400 | 16 / 24 | paragraphs |
| `body_small` | DM Sans 400 | 14 / 20 | row subtitles |
| `label` | DM Sans 500 | 13 / 18 | field labels, status words |
| `overline` | DM Sans 600 | 13 / 18, 0.08em tracking, caps | section headers |
| `button` | DM Sans 600 | 16 / 22 | button labels |

**Fonts:**
- The fonts come from `@expo-google-fonts/fraunces` and `@expo-google-fonts/dm-sans`, loaded in `App.js` with the splash screen held until they're ready.
- If they fail to load, the app still opens and the system font fills in.
- Every style keeps a line height, and nothing turns off font scaling, so text grows with the system setting.

### Spacing, radius, sizes

- **`SPACING`:** xxs 2, xs 4, sm 8, md 16, lg 24, xl 32, xxl 48, xxxl 64. Screens use `SIZES.screen_padding` (24) on the sides.
- **`RADIUS`:** sm 8 (inputs), md 12 (sheets), button 26 (every button is a full pill), pill.
- **`SIZES`:**
  - touch 44, `button_medium` 52, `row_min_height` 64
  - `row_icon` 24, `chevron` 18, `progress` 4
  - `header_avatar` 44, `content_max_width` 600
- **`SHADOWS`:** only `high` has a shadow, and only sheets use it. `low` and `medium` are flat.

## Components (`components/ui/`)

| Component | What it's for |
| --- | --- |
| `Button` | Every button is a pill, 52 tall. `primary`: green with white words (one per screen or sheet, icon on the left). `secondary`: see-through with a `border_strong` outline. `tertiary`: green words only. `destructive`: terracotta words in a terracotta outline, never a red block. |
| `ListRow` (the Row) | The main list pattern: a 24pt green line icon (or an outlined initials circle), a 17 medium title, a 14 muted subtitle (`subtitle_tone="danger"` makes it terracotta), something on the right, an 18 chevron, at least 64 tall, a hairline on top, and one under the last row. |
| `StatusLabel` | A status as a small line icon and colored words: green for paid or done, terracotta for overdue or urgent, amber for waiting, muted for neutral. It takes a status name (Open, Paid...) or a plain tone. `StatusPill` now just draws a StatusLabel. |
| `SummaryBlock` | The hero amount block: a muted label, the figure in Fraunces 58 (`size="small"` gives 30), and a muted caption, with room under it for a `ProgressLine`. No card. |
| `ProgressLine` | 4pt of green with a round end on a hairline track. |
| `KpiTile` | No tile: a muted label, a Fraunces 30 figure, and a muted caption. |
| `SectionHeader` | 13 semibold caps, 0.08em tracking, muted. |
| `SegmentedControl`, `Chip` | Tabs on a hairline with the picked one underlined in green. See-through chips with a warm outline, where the picked chip has a green edge and green words. |
| `TextField`, `CurrencyInput`, `DateField`, `listStyles.field_input` | White, a hairline edge, 8 corners, 52 tall, a muted label above, a green focus edge, and an error in terracotta with an alert icon. |
| `ModalCard`, `sheet.js` | White sheets with 12 corners, the only shadow in the app. |
| `Toast` | An ink pill with white words at the bottom, one per routine success. |
| `EmptyState` | One muted line icon, a Fraunces 22 title, a muted sentence, and one green pill. |
| `Wordmark` | "Rent Well" in Fraunces 500 next to a small green line house (`align="left"` for the dashboard's top bar). |
| `Avatar` | Initials in ink inside a hairline circle. |
| `IconCircle` | Now just the line icon in its tone color (the circle is gone). The name stayed so callers keep working. |
| `DemoBanner` | A thin green strip with white words, and two text buttons: Switch view, and Exit Demo Mode (underlined). |
| `lineIcon(name)` | Swaps a filled Ionicons name for its outline twin. |

## Rules

- **Fewer boxes:**
  - Lists are rows on the paper.
  - Groups are separated by whitespace and a section header.
  - Only a sheet is a box.
- **Status:**
  - Never only color: always a line icon and words.
  - No filled pills.
- **Numbers:**
  - The big ones are Fraunces, and money uses `NUMBERS` (tabular digits).
  - Money always goes through `formatCurrency` or `formatCents`.
- **Buttons:**
  - One primary pill per screen or sheet.
  - Anything else is secondary, tertiary (text), or destructive (outlined).
- **Accessibility:**
  - Touch targets are at least 44 by 44 (rows are 64).
  - Every pressable has a role and a label, and picked chips and tabs say so.
  - Animations and sheet transitions check `useReduceMotion()`.
- **Haptics** only on confirm and save. Routine success gets a toast.
- **Charts:** a single green line or green bars on the paper, with hairline gridlines and no card.

## Do and don't

| Do | Don't |
| --- | --- |
| Put the one number that matters in Fraunces, big, with a muted label above it. | Make a grid of tiles with icons and colored backgrounds. |
| Use hairline rows with a line icon and a chevron. | Wrap a list in a card, or put the icon in a tinted circle. |
| Show a status as an icon and colored words. | Use a filled pill or color alone. |
| Use terracotta for overdue and urgent only. | Use red blocks, or terracotta for routine things. |
| Leave whitespace between sections. | Add shadows, gradients, or borders around groups. |

## Tab bar and drawer

- **Tab bar:** paper (`background`) with one `hairline` on top and no shadow. 56 tall plus the home indicator (`SIZES.tab_bar`). A 24 outline icon (`SIZES.tab_icon`) and a DM Sans 500 label at 12, green (`cta`) for the tab you're on and `text_muted` for the rest. The label can scale up to 1.3 times and stays on one line.
- **Badges:** a count on Messages (terracotta `danger` fill, white numbers), and an 8 point terracotta dot (`SIZES.tab_dot`) on Payments when something is overdue and on the landlord's Work Orders while an order is still Open. The tab's accessibility label says it in words ("Payments, something is overdue"), so it's never color only.
- **Drawer:** paper, 300 wide (`SIZES.drawer_width`), a hairline on its right edge, no shadow, and the ink `backdrop` over the screen. At the top: the Wordmark (small, left) and a muted role line ("Landlord", "Tenant", or the demo side). Then a section header per group (Main, Rentals, Money, Records, Schedule, Account, or Repairs, Schedule, and Account for tenants) and plain rows: a 24 green line icon, a 17 medium label, a hairline on top, 52 tall (`SIZES.drawer_row`). The row you're on gets `surface_raised` and a semibold green label, and says it's selected to a screen reader.
- **Headers:** the tab and drawer headers use the same paper bar and ink title as the stack. The menu button (`menu-outline`, 44 square) sits on the left, and hides on an iPad (768 and wider, `SIZES.wide_layout`) where the drawer stays open on the side.
- **Gestures:** the drawer swipe starts within 24 points of the left edge (`SIZES.drawer_swipe_edge`) so it doesn't catch the chip rows.

## Onboarding, tours, and empty states

- **Setup checklist** (`features/home/components/OnboardingCard.js`): it shows at the top of a new landlord's Dashboard in real mode only.
  - Three ruled rows: Add a property, Invite a tenant, Set the rent.
  - A done step gets a green check, struck-through words, and "Done". A step that can't start yet shows a muted icon and says why. The step to do next has a green icon and a chevron.
  - A section header with "1 of 3", the green progress line, and a green "Hide this for good" text button.
  - It goes away once every step is done.
- **Demo tour** (`features/home/components/DemoTourSheet.js`): the standard bottom sheet. A Fraunces title, one muted line, four ruled rows each with a green line icon and a sentence, and one green "Got It" pill.
- **Empty states:** every list says what goes there in a Fraunces title and one muted sentence, with the screen's own add action as the one green pill. A list that only someone else fills (Messages for a tenant, Past Requests, tenant Payments) has no button.

## Dark mode

- **Appearance:** Settings has System, Light, and Dark. It's saved on the phone under `rent_well_appearance` (not per account), so it holds before login, in the demo, and after logging out. System follows the phone's setting live. The splash stays up until the choice is read, so the first screen is never the wrong theme. The native splash follows the phone's own setting (`app.json` has a dark splash background), since nothing can be read before the app starts.
- **The palette:** `constants/theme.js` has `LIGHT_COLORS` and `DARK_COLORS` with the same token names, and `COLORS` always reads the active one. The dark one stays warm Hearth:

| Token | Dark | What it is |
| --- | --- | --- |
| `background` | `#1B1814` | the page, dark walnut |
| `surface`, `muted`, `surface_light` | `#24201B` | sheets and cards |
| `surface_raised` | `#2E2923` | pressed and picked rows |
| `surface_sunken` | `#1F1B17` | text boxes |
| `text`, `title` | `#F1EBE0` | warm cream |
| `text_muted` | `#A99F92` | quiet words |
| `hairline`, `border` | `#3A342C` | rules |
| `border_strong` | `#4F4739` | outlines |
| `cta`, `primary`, `success`, `success_text` | `#7FB89B` | a lighter forest green |
| `danger` / `danger_text` | `#E08A6E` / `#E89A80` | a lighter terracotta |
| `warning_text` | `#E0B062` | amber |
| `on_cta`, `text_light` | `#14110E` | the words on the light fills (dark, since the fills are light in dark mode) |
| `on_photo` | `#FFFFFF` | words over a photo on the black backdrop, both themes |

- **Rules:**
  - Colors only come from `COLORS`, in both themes. No hex anywhere else.
  - Styles are built with `themedStyles((COLORS) => ({ ... }))` (`util/themedStyles.js`), once per palette. Color tables and navigator options use `themed((COLORS) => ...)` from `constants/theme.js`. Colors read while drawing (`color={COLORS.cta}`) are always the active palette.
  - `useTheme()` (`store/ThemeContext.js`) gives `scheme`, `is_dark`, `colors`, `preference`, and `setPreference`.
  - A theme switch redraws the navigator and puts you back on the same screen. The status bar, the navigation theme, the tab bar, the drawer, headers, sheets, toasts, inputs, chat bubbles, the Profit chart, skeletons, the demo banner, Welcome, and the wordmark all read the palette.
  - Every text and surface pair, every state on its tint, every fill, the style pairs, and the tab bar and drawer pairs are checked for AA in both palettes (`constants/theme.test.js`, `components/ui/stylePairs.test.js`, `navigation/chromeStyles.test.js`).

## Payments screens

The ledger screens follow the same rules:
- A hero balance in Fraunces.
- A muted line for the next rent and the deposit.
- One green "Record payment" pill and a secondary "More" pill (an action sheet with Add charge, Edit rent schedule, and Void).
- Months as section headers over plain rows, with the status as an icon and words ("Overdue, was due Oct 1", "Paid Sep 2 by Zelle") and the amount on the right.

| Landlord | Rent Ledger | Tenant | Payment Record |
| --- | --- | --- | --- |
| ![Payments](screenshots/payments.png) | ![Rent ledger](screenshots/rent_ledger.png) | ![Tenant payments](screenshots/payments_tenant.png) | ![Payment record](screenshots/payment_record.png) |

## Search, Calendar, and the lock screen

- **Search** (`features/search/screens/SearchScreen.js`): a white search box with a hairline edge (`list_styles.search_input`), a muted search icon inside it on the left and a 44 square clear button on the right. Results are plain `ListRow`s under `SectionHeader`s with a count, each with its section's green line icon. The matching words are DM Sans 600 in `cta`, so a match shows by weight as well as color. A charge that's overdue keeps the terracotta subtitle. "N results" sits above the list in a muted caption and is read out once typing stops. Before typing: recent searches as rows with a green "Clear" on the section header, or an EmptyState ("Search everything"). Nothing found: an EmptyState with a green "Clear Search" pill.
- **Calendar** (`features/calendar/screens/CalendarScreen.js`): no library. The month title in Fraunces (`TYPE.title`) between two 44 square chevrons, a green "Today" text link when you've moved away, muted weekday letters, and seven columns of day cells at least 56 tall. The picked day gets a 2 point green outline, today's number is semibold green and underlined, days from the months around it are muted. Under the number, up to three 6 point dots, one per tone (terracotta past due, amber due, green paid or done, muted other), and a legend under the grid says what each means. The agenda is plain `ListRow`s: past due rows get the terracotta alert icon and a terracotta subtitle that starts with "Overdue". Rows from today on have a 44 square green plus on the right ("Add to my calendar"). The day numbers and weekday letters cap font scaling at 1.3 so the grid never breaks, everything else scales.
- **Add to calendar sheet** (`features/calendar/components/AddToCalendarSheet.js`): the standard bottom sheet. A DM Sans 600 title, one to three body lines (how many, where they go, the demo note, why the phone will ask), and a secondary "Not Now" next to the green pill.
- **Lock screen** (`features/security/components/LockScreen.js`): covers the whole app on paper. The Wordmark (medium, no tagline) and one muted line in the middle, then the green "Unlock with Face ID" pill (the words follow the phone), a green "Use Passcode" text button, and "Log Out" as a text button. After three failed tries a terracotta line explains and Log Out becomes an outlined pill. It's a modal for screen readers, and the app under it is hidden from them.
- **Security in Settings** (`features/security/components/SecurityCard.js`): a card like Appearance, with the switch on the right of its label (green track when on) and one muted line under it.

## Forms: Input with an inline error, and the counter

The work order form (`features/workOrders/components/WorkOrderForm.js`) is built from three small pieces in `components/forms/`. Other forms keep their own inputs for now.

- **Input** (`components/forms/Input.js`): the lecture's shape, `label`, `style`, `invalid`, and `textInputConfig` (everything the text box needs, including its `ref`), plus `errorText`, `helperText`, `counter`, and `accessory`.
  - The label is a DM Sans 500 muted line above the box. The box is `surface_sunken` with a `border_strong` hairline, 52 tall, 8 corners. Multiline boxes start 128 tall and grow on phones.
  - Invalid: the label and the border turn `danger_text`, the border goes to 1.5, and the message sits right under the box with the alert-circle line icon, so it's never color only. A screen reader hears the message as the field's hint, and the message is a polite live region.
  - Read only (a value the server can't change): `surface_raised` with `text_muted`, and a helper line says why.
  - Counter: "42/500" on the right of the line under the box, tabular digits, `text_muted`, and `warning_text` in DM Sans 500 from 90 percent of the limit. Screen readers hear "42 of 500 characters used". The box also gets `maxLength`, so the count can't pass the limit.
- **ChoiceChips** (`components/forms/ChoiceChips.js`): a labeled radio group of the standard chips with the same inline error under them. An invalid group gives every chip a `danger_text` border.
- **DateInput** (`components/forms/DateInput.js`): a typed YYYY-MM-DD box (`maxLength` 10) with a 44 square calendar button inside the row. iOS opens the inline picker in a card under the box with a Done text button, Android opens its dialog, and the web just types. The picker follows the theme (`themeVariant`) and uses `cta` as its accent, and the minimum and maximum dates come from the form's rules.
- **The form around them:** one column at most `content_max_width` wide, in a ScrollView inside a KeyboardAvoidingView. A failed submit puts the lecture's one summary line ("Invalid input values, please check your data") above the buttons in `danger_text` with the alert icon, scrolls to the first bad field, and announces it. Cancel is a tertiary text button next to the green pill (Add or Update), each half the row.

## Choices (milestone 3 device fixes)

One rule for every choice, written out at the top of `components/forms/ChoiceChips.js`:

- **2 to 4 short options that rule each other out** (Repeat: None, Monthly, Yearly, or a Yes/No): `SegmentedControl` with `variant="choice"`.
  - One `border_strong` outline around equal-width segments, with thin dividers between them.
  - The picked segment fills with `cta`, with its words in `on_cta`. Roles are `radiogroup` and `radio`.
- **A longer single choice** (category, payment method, property): `ChoiceChips`.
  - Every chip has a 1 point `border_strong` outline. The picked one fills with `cta` and gets a check (`on_cta`), so it's never color only.
  - Chips sit in left-aligned rows of equal width with even gaps. The last row never has one chip alone when another column count avoids it.
  - Chips are 36 drawn plus 8 of hitSlop above and below, so at least 44 to tap.
- **A multi choice** (split with): `ChoiceChips` with `multiple`. Each chip is a `checkbox` with its own check.
- **Everywhere:**
  - Chips never stretch past 1.5 times their natural width, so a short list in landscape doesn't turn into giant pills.
  - Text grows to 1.3 with the system size and wraps to two lines instead of clipping.
  - The dark palette uses the same tokens.
- **Filter bars over a list** (All, Open, Resolved) stay underline tabs (`SegmentedControl`'s default look) or a scrolling row of `Chip`.
- **No hand-rolled chips:** a feature never defines its own `chip` or `chip_active` style. `navigation/choiceControls.test.js` enforces this.

## Loading, error, and empty states (milestone 2)

Every screen that reads from the API (rent-well-api) shows one of these instead of a blank screen.

- **`ScreenState`** (`components/ui/ScreenState.js`): `status` is `loading`, `error`, or `empty`.
  - Loading: a green spinner and a muted label ("Loading documents"). With Reduce Motion on, the
    spinner is a still hourglass icon. It's one accessible element with the progress bar role.
  - Error: the cloud-offline line icon in amber, a Fraunces title ("Couldn't load this"), the message,
    and a secondary Try Again pill. It's announced as an alert.
  - Empty: the existing EmptyState (line icon, Fraunces title, one sentence, one green pill).
- **`InlineError`** (`components/ui/InlineError.js`): an amber banner (`warning_tint` with
  `warning_text`, AA in both themes) over data that's still on screen, when a refresh failed or a save
  didn't go through. Words and an icon carry the meaning, never color alone, and Retry (or OK for a save
  message) is a 44pt target.
- **`withDataScreen(Screen, { stores, label })`** (`components/ui/DataScreen.js`): wraps a screen so
  it shows the loading or error `ScreenState` while its stores load, and the banner on top once it has
  data. The screen keeps the same place in the tree, so a banner never clears a form.
- `ErrorState` and the skeleton list still work as before. `ErrorState` draws `ScreenState` now, and the
  skeleton is a single accessible "Loading" element.
- Forms keep what was typed when a save fails, and say why in an inline error above the buttons.
- Photo and receipt uploads go to the API's storage through presigned URLs (`util/uploads.js`). Document
  files and scans stay on the phone, since the API has no routes for documents yet.

## Auth forms (Assignment 12)

Log In, Landlord Sign Up, and Tenant Sign Up share one set of pieces in `components/Auth/`, in the lecture's shape.

- **AuthInput** wraps `components/forms/Input`, so the box, the label, and the message under it look exactly like the work order form. Email boxes use the email keyboard with no capitals or autocorrect. Passwords are hidden, with a 44 square eye button beside the box (the same spot as the date picker's button) that says "Show password" or "Hide password". `textContentType` and `autoComplete` are set (username, password, newPassword) so iOS password managers fill and save them.
- **AuthForm**: one column, Next on the keyboard moves down the boxes and Done on the last one submits. The submit is the full width green pill (Log In, Create Account, Join). Sign up asks for the email and the password twice, and "At least 10 characters." sits under the password as a helper line.
- **Messages:** each box gets its own message under it (the alert icon plus `danger_text`, never color only), the confirm boxes only speak up once the first box is right, and typing in a box clears its own message. A failure from the API (wrong email or password, no network, email taken) shows on the `danger_tint` line above the form, which is an alert for screen readers, and if it belongs to a box it shows under that box too. Raw API error codes never reach the screen.
- **LoadingOverlay**: while the request runs, a backdrop covers the form with a small white sheet (12 corners, the one sheet shadow) holding the shared `ScreenState` loading ("Logging in..." or "Creating user..."). The form stays underneath with what was typed, it's hidden from screen readers while the sheet is up, and the button is disabled so a second tap sends nothing. With Reduce Motion the spinner is the still hourglass.
- **Setup message:** with no API address (`EXPO_PUBLIC_API_BASE_URL`) in `.env`, the three screens show one message on the error line saying what to add, and the button sends nothing.
- **Log Out** stays a secondary pill on Settings and both homes, and the drawer ends with a Log Out row under Settings (the log-out line icon and the label in `danger_text`). In the demo the same row says Exit Demo.

## Visual QA

The screenshots come from rendering the demo on the web in a scratch copy of the repo outside the project:
- react-native-web, react-dom, and @expo/metro-runtime are installed there.
- Tiny mocks stand in for the native-only modules.
- Headless Chrome takes the pictures at 390 by 844, 360 by 640, and 820 by 1180.

Nothing from that setup is in this repo.
