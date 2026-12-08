import fs from 'node:fs';
import path from 'node:path';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App, { forgetNavigationState } from '../App';
import { navigation_ref } from '../util/navigationRef';
import { hubs } from './navigationMap';
import { screenSidePadding } from '../util/layout';
import { SIZES } from '../constants/theme';

// milestone 3 follow-ups: on its side a phone has its notch or navigation bar on the left or right, and
// the list tab screens (Payments, Work Orders, Messages, My Requests) only padded SIZES.screen_padding, so
// rows could sit under it. every tab screen pads the screen padding plus the side inset now

// odd, different insets on each side so a padding made from them can't be a plain spacing value
jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 0, right: 59, bottom: 21, left: 47 }),
  };
});
// a phone on its side
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 844, height: 390, scale: 3, fontScale: 1 }),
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

jest.setTimeout(30000);

const expected_left = SIZES.screen_padding + 47;
const expected_right = SIZES.screen_padding + 59;

beforeEach(async () => {
  await AsyncStorage.clear();
  forgetNavigationState();
});

// lets the providers and the navigator finish their async work
async function settle() {
  for (let index = 0; index < 3; index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

// opens the demo on one side, like tapping through Welcome and the chooser
async function startDemo(choice) {
  render(<App />);
  await settle();
  fireEvent.press(await screen.findByText('Try the Demo'));
  await settle();
  fireEvent.press(screen.getByLabelText(choice));
  await settle();
}

// true when some view (or scroll content) pads both sides with the screen padding plus the inset
function padsBothSides(node) {
  const styles = [node.props && node.props.style, node.props && node.props.contentContainerStyle];
  const here = styles.some((style) => {
    const flat = StyleSheet.flatten(style) || {};
    return flat.paddingLeft === expected_left && flat.paddingRight === expected_right;
  });
  return (
    here || (node.children || []).some((child) => typeof child !== 'string' && padsBothSides(child))
  );
}

describe('the side inset rule', () => {
  test('the screen padding plus each side inset', () => {
    expect(screenSidePadding({ left: 47, right: 59 })).toEqual({
      paddingLeft: SIZES.screen_padding + 47,
      paddingRight: SIZES.screen_padding + 59,
    });
    expect(screenSidePadding(undefined)).toEqual({
      paddingLeft: SIZES.screen_padding,
      paddingRight: SIZES.screen_padding,
    });
  });

  test.each([
    ['Demo as Landlord', hubs.owner.tabs],
    ['Demo as Tenant', hubs.tenant.tabs],
  ])('%s, landscape: every tab screen clears the notch on both sides', async (choice, tabs) => {
    await startDemo(choice);
    for (const route_name of tabs) {
      act(() => navigation_ref.navigate(route_name));
      await settle();
      expect(navigation_ref.getCurrentRoute().name).toBe(route_name);
      if (!padsBothSides(screen.UNSAFE_root)) {
        throw new Error(route_name + " doesn't add the left and right safe area insets");
      }
    }
  });
});

// the files behind the tab screens, the Payments tab is a switch between its two views
const tab_screen_files = [
  'features/home/screens/DashboardScreen.js',
  'features/home/screens/TenantHomeScreen.js',
  'features/workOrders/screens/WorkOrdersScreen.js',
  'features/workOrders/screens/MyRequestsScreen.js',
  'features/messages/screens/MessagesScreen.js',
  'features/payments/components/OwnerPaymentsView.js',
  'features/payments/components/TenantPaymentsView.js',
];

describe('static guard: tab screens use the shared side padding', () => {
  test.each(tab_screen_files)('%s', (file) => {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    expect(/useScreenSidePadding\(|screenSidePadding\(/.test(source)).toBe(true);
    // no copied paddingLeft from the inset, the helper owns that line
    expect(/paddingLeft: SIZES\.screen_padding \+ insets\.left/.test(source)).toBe(false);
  });
});
