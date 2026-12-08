import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App, { forgetNavigationState } from '../App';
import { navigation_ref } from '../util/navigationRef';
import { setActiveScheme } from '../constants/theme';
import { seededApi, signInAs } from '../scripts/testing/fakeApi';

// phone bugs 3: every list screen for a brand new landlord and a brand new tenant with nothing in it yet.
// each one has to read like a sentence (no "undefined", "null", "NaN", or "[object Object]"), and an empty
// list's button has to go where it says

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve()),
  hideAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('@expo-google-fonts/fraunces', () => ({
  useFonts: () => [true, null],
  Fraunces_400Regular: 1,
  Fraunces_500Medium: 1,
}));
jest.mock('@expo-google-fonts/dm-sans', () => ({
  DMSans_400Regular: 1,
  DMSans_500Medium: 1,
  DMSans_600SemiBold: 1,
}));

jest.setTimeout(60000);

// words that only show up when a value was missing or the wrong type
const broken_words = /\bundefined\b|\bnull\b|\bNaN\b|\[object Object\]/;

let api;

// lets the fetches and timers finish
async function settle(rounds) {
  for (let index = 0; index < (rounds || 8); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

// signs up through the fake rent-well-api, the same request the sign up screens send
async function signUp(path, body) {
  const response = await global.fetch(process.env.EXPO_PUBLIC_API_BASE_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const made = await response.json();
  await signInAs(api, made.user.id);
  return made.user;
}

// the brand new landlord, no properties, tenants, or anything else
function newOwner() {
  return signUp('/auth/register-owner', {
    name: 'Robin Hale',
    email: 'robin@example.com',
    password: 'long-enough-11',
  });
}

// the brand new tenant, joined from a seeded invite: a rental, and nothing sent or paid yet
function newTenant() {
  return signUp('/auth/register-tenant', {
    name: 'Casey Lin',
    email: 'casey@example.com',
    password: 'long-enough-11',
    inviteCode: 'K7M2-QX9P',
  });
}

// opens the App signed in, then one screen
async function open(route_name) {
  forgetNavigationState();
  render(<App />);
  await settle(14);
  act(() => navigation_ref.navigate(route_name));
  await settle();
}

// every word on screen, in the Text and in what a screen reader says
function everythingSaid() {
  const said = [];
  function walk(node) {
    if (!node || typeof node !== 'object') {
      if (typeof node === 'string') {
        said.push(node);
      }
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const props = node.props || {};
    ['accessibilityLabel', 'accessibilityHint', 'placeholder', 'title'].forEach((key) => {
      if (typeof props[key] === 'string') {
        said.push(props[key]);
      }
    });
    (node.children || []).forEach(walk);
  }
  walk(screen.toJSON());
  return said;
}

// the empty state box holding this title, so its button is found and not a header button with the same words
function emptyBox(title, action_label) {
  let node = screen.getByText(title);
  while (node && !within(node).queryByText(action_label)) {
    node = node.parent;
  }
  return node;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  forgetNavigationState();
  setActiveScheme('light');
  api = seededApi();
});

// screen, its empty title, the button, and where the button goes (null when it opens a form on the screen)
const owner_lists = [
  ['WorkOrders', 'No work orders yet', 'Add a Work Order', 'NewWorkOrder'],
  ['Messages', 'No conversations yet', 'Invite a Tenant', 'InviteTenant'],
  ['Payments', 'No rent to track yet', 'Go to Tenants', 'Tenants'],
  ['Tenants', 'No properties or tenants yet', 'Invite a Tenant', 'InviteTenant'],
  ['Properties', 'No properties yet', 'Add Property', null],
  ['Leases', 'No leases yet', 'Open Tenants', 'Tenants'],
  ['Documents', 'No documents yet', 'Add Document', null],
  ['Checklist', 'No checklists yet', 'New Checklist', null],
  ['Expenses', 'No expenses yet', 'Add Expense', null],
  ['Mileage', 'No trips yet', 'Add Trip', null],
  ['PropertiesMap', 'No properties on the map yet', 'Go to Properties', 'Properties'],
];

// screens with no list to be empty, they still have to read right with nothing in them
const owner_others = [
  'Dashboard',
  'Profit',
  'YearEndReport',
  'Calendar',
  'Search',
  'Notifications',
  'InviteTenant',
];

const tenant_lists = [
  ['MyRequests', 'No requests yet', 'Report an Issue', 'NewWorkOrder'],
  ['PastRequests', 'No requests yet', 'Report an Issue', 'NewWorkOrder'],
];

const tenant_others = ['TenantHome', 'Payments', 'Calendar', 'Search', 'Notifications'];

describe('a brand new landlord', () => {
  test.each(owner_lists)(
    '%s shows its empty state, and the button works',
    async (route_name, title, action_label, goes_to) => {
      await newOwner();
      await open(route_name);
      expect(navigation_ref.getCurrentRoute().name).toBe(route_name);
      expect(everythingSaid().filter((text) => broken_words.test(text))).toEqual([]);
      const box = emptyBox(title, action_label);
      expect(box).toBeTruthy();
      const buttons_before = screen.getAllByRole('button', { includeHiddenElements: true }).length;
      fireEvent.press(within(box).getByText(action_label));
      await settle();
      if (goes_to) {
        expect(navigation_ref.getCurrentRoute().name).toBe(goes_to);
      } else {
        // the form opens on this screen (a sheet hides what's behind it from the screen reader, so count both)
        expect(navigation_ref.getCurrentRoute().name).toBe(route_name);
        expect(
          screen.getAllByRole('button', { includeHiddenElements: true }).length,
        ).toBeGreaterThan(buttons_before);
      }
      expect(everythingSaid().filter((text) => broken_words.test(text))).toEqual([]);
    },
  );

  test.each(owner_others)('%s reads right with no data', async (route_name) => {
    await newOwner();
    await open(route_name);
    expect(navigation_ref.getCurrentRoute().name).toBe(route_name);
    expect(everythingSaid().filter((text) => broken_words.test(text))).toEqual([]);
  });
});

describe('a brand new tenant', () => {
  test.each(tenant_lists)(
    '%s shows its empty state, and the button works',
    async (route_name, title, action_label, goes_to) => {
      await newTenant();
      await open(route_name);
      expect(navigation_ref.getCurrentRoute().name).toBe(route_name);
      expect(everythingSaid().filter((text) => broken_words.test(text))).toEqual([]);
      // a tenant who still lives there is never told their tenancy ended
      expect(screen.queryByText('Read only, since your tenancy has ended.')).toBeNull();
      fireEvent.press(within(emptyBox(title, action_label)).getByText(action_label));
      await settle();
      expect(navigation_ref.getCurrentRoute().name).toBe(goes_to);
    },
  );

  test.each(tenant_others)('%s reads right with no data', async (route_name) => {
    await newTenant();
    await open(route_name);
    expect(navigation_ref.getCurrentRoute().name).toBe(route_name);
    expect(everythingSaid().filter((text) => broken_words.test(text))).toEqual([]);
  });

  test('Messages lists the landlord with nothing sent yet, and the thread opens the right way up', async () => {
    await newTenant();
    await open('Messages');
    expect(screen.getByText('Taylor Brooks')).toBeTruthy();
    // the avatar's initials, hidden from the screen reader since the name is right next to them
    expect(screen.getByText('TB', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('No messages yet')).toBeTruthy();
    expect(everythingSaid().filter((text) => broken_words.test(text))).toEqual([]);
    fireEvent.press(screen.getByText('Taylor Brooks'));
    await settle();
    expect(navigation_ref.getCurrentRoute().name).toBe('MessageThread');
    expect(screen.getByTestId('thread-empty')).toBeTruthy();
    expect(screen.getAllByText('Taylor Brooks').length).toBeGreaterThan(0);
    expect(everythingSaid().filter((text) => broken_words.test(text))).toEqual([]);
  });
});

describe('a former tenant', () => {
  test('Past Requests still says it is read only, with no button to report', async () => {
    const tenant = await newTenant();
    // the landlord ends the new rental
    const bundle = Object.values(api.state.bundles).find((item) =>
      item.tenancies.some((tenancy) => tenancy.tenant_id === tenant.id),
    );
    bundle.tenancies
      .filter((tenancy) => tenancy.tenant_id === tenant.id)
      .forEach((tenancy) => {
        tenancy.status = 'ended';
        tenancy.ended_at = new Date().toISOString();
      });
    await open('PastRequests');
    expect(screen.getByText('Read only, since your tenancy has ended.')).toBeTruthy();
    expect(screen.getByText('No past requests')).toBeTruthy();
    expect(screen.queryByText('Report an Issue')).toBeNull();
  });
});
