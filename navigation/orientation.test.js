import { Alert } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App, { forgetNavigationState } from '../App';
import { navigation_ref } from '../util/navigationRef';
import { setActiveScheme } from '../constants/theme';
import { isLandscapeSize, modal_orientations } from '../util/orientation';

// milestone 3: the app turns with the phone now, so I render the real App in the demo at a phone held sideways
// (800 by 360) and upright (390 by 844), open the main screens, and check the homes switch to two columns

// every useWindowDimensions call in the app reads this, so one test can turn the "phone"
let mock_window = { width: 390, height: 844, scale: 3, fontScale: 1 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => mock_window,
}));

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

const landscape = { width: 800, height: 360, scale: 3, fontScale: 1 };
const portrait = { width: 390, height: 844, scale: 3, fontScale: 1 };

// lets the providers and the navigator finish their async work
async function settle(rounds) {
  for (let index = 0; index < (rounds || 6); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

// opens a screen by name the way a tap would
async function go(route_name, params) {
  act(() => navigation_ref.navigate(route_name, params));
  await settle();
}

// renders the App and starts the demo on one side
async function startDemo(label) {
  forgetNavigationState();
  render(<App />);
  await settle();
  fireEvent.press(await screen.findByText('Try the Demo'));
  await settle();
  fireEvent.press(screen.getByLabelText(label));
  await settle();
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  setActiveScheme('light');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('wider than tall is landscape, and every sheet is allowed to turn', () => {
  expect(isLandscapeSize(800, 360)).toBe(true);
  expect(isLandscapeSize(390, 844)).toBe(false);
  expect(isLandscapeSize(500, 500)).toBe(false);
  expect(modal_orientations).toEqual(
    expect.arrayContaining(['portrait', 'landscape-left', 'landscape-right']),
  );
});

describe.each([
  ['landscape', landscape, 'home-landscape', 'home-grid-2'],
  ['portrait', portrait, 'home-portrait', 'home-grid-1'],
])('in %s', (name, size, home_layout, home_grid) => {
  beforeEach(() => {
    mock_window = size;
  });

  test('the landlord side renders its main screens, and the Dashboard picks the right layout', async () => {
    await startDemo('Demo as Landlord');
    expect(navigation_ref.getCurrentRoute().name).toBe('Dashboard');
    expect(screen.getByTestId(home_layout)).toBeTruthy();
    // final demo pass: the rows go two across on a phone on its side, one column upright
    expect(screen.getByTestId(home_grid)).toBeTruthy();
    for (const route_name of [
      'WorkOrders',
      'Payments',
      'Messages',
      'Properties',
      'PropertiesMap',
      'Calendar',
      'Expenses',
      'NewWorkOrder',
      'Settings',
    ]) {
      await go(route_name);
      expect(navigation_ref.getCurrentRoute().name).toBe(route_name);
    }
  });

  test('the tenant side renders its main screens, and My Home picks the right layout', async () => {
    await startDemo('Demo as Tenant');
    expect(navigation_ref.getCurrentRoute().name).toBe('TenantHome');
    expect(screen.getByTestId(home_layout)).toBeTruthy();
    expect(screen.getByTestId(home_grid)).toBeTruthy();
    for (const route_name of ['MyRequests', 'Payments', 'Messages', 'Calendar', 'NewWorkOrder']) {
      await go(route_name);
      expect(navigation_ref.getCurrentRoute().name).toBe(route_name);
    }
  });

  test('the sign in screens render', async () => {
    forgetNavigationState();
    render(<App />);
    await settle();
    fireEvent.press(await screen.findByText('Log In'));
    await settle();
    expect(navigation_ref.getCurrentRoute().name).toBe('Login');
    await go('RegisterOwner');
    expect(navigation_ref.getCurrentRoute().name).toBe('RegisterOwner');
  });
});
