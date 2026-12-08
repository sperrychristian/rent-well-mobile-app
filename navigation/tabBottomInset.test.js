import fs from 'node:fs';
import path from 'node:path';
import { StyleSheet } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App, { forgetNavigationState } from '../App';
import { navigation_ref } from '../util/navigationRef';
import { navigation_map, hubs } from './navigationMap';
import { screenBottomPadding } from '../util/layout';
import { SPACING } from '../constants/theme';

// milestone 3 device fixes: the Home tab stopped short above the tab bar because the screen padded the
// home indicator and the tab bar did too. a tab screen adds 0, the tab bar owns the bottom inset

// an odd inset, so a padding made from it can't be mistaken for a plain spacing value
const mock_bottom_inset = 37;

jest.mock('react-native-safe-area-context', () => {
  const actual = jest.requireActual('react-native-safe-area-context');
  return {
    ...actual,
    useSafeAreaInsets: () => ({ top: 47, right: 0, bottom: 37, left: 0 }),
  };
});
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

// true when this node or anything under it is a tab button or a drawer row (they own the inset)
function holdsBarOrDrawer(node) {
  const test_id = node.props && node.props.testID;
  if (
    typeof test_id === 'string' &&
    (test_id.startsWith('tab-') || test_id.startsWith('drawer-'))
  ) {
    return true;
  }
  return (node.children || []).some(
    (child) => typeof child !== 'string' && holdsBarOrDrawer(child),
  );
}

// true for a Modal: a sheet covers the whole screen, tab bar included, so it pads the inset itself
function isModal(node) {
  const type = node.type;
  const name = typeof type === 'string' ? type : type && (type.displayName || type.name);
  return name === 'Modal' || name === 'RCTModalHostView';
}

// every view whose bottom padding is the inset, alone or plus a spacing step (modals left out)
function insetPaddedNodes(node, found) {
  if (isModal(node)) {
    return found;
  }
  const padded_values = [0, SPACING.sm, SPACING.md, SPACING.lg, SPACING.xl].map(
    (extra) => mock_bottom_inset + extra,
  );
  const styles = [node.props && node.props.style, node.props && node.props.contentContainerStyle];
  styles.forEach((style) => {
    const flat = StyleSheet.flatten(style) || {};
    if (padded_values.includes(flat.paddingBottom) && !holdsBarOrDrawer(node)) {
      found.push(node);
    }
  });
  (node.children || []).forEach((child) => {
    if (typeof child !== 'string') {
      insetPaddedNodes(child, found);
    }
  });
  return found;
}

describe('the bottom inset rule', () => {
  test('a tab screen adds 0, anything else adds the inset', () => {
    expect(screenBottomPadding(true, 34)).toBe(0);
    expect(screenBottomPadding(false, 34)).toBe(34);
    expect(screenBottomPadding(false, undefined)).toBe(0);
  });

  test.each([
    ['Demo as Landlord', hubs.owner.tabs],
    ['Demo as Tenant', hubs.tenant.tabs],
  ])('%s: no tab screen pads the home indicator again', async (choice, tabs) => {
    await startDemo(choice);
    for (const route_name of tabs) {
      act(() => navigation_ref.navigate(route_name));
      await settle();
      expect(navigation_ref.getCurrentRoute().name).toBe(route_name);
      const offenders = insetPaddedNodes(screen.UNSAFE_root, []);
      if (offenders.length > 0) {
        throw new Error(
          route_name +
            ' pads the bottom inset (' +
            mock_bottom_inset +
            ') on top of the tab bar: ' +
            offenders.map((node) => node.props.testID || node.type).join(', '),
        );
      }
    }
  });
});

describe('static guard: tab screens leave the bottom inset to the tab bar', () => {
  const root = path.join(__dirname, '..');

  // the screen file plus the components it imports from its own feature folder (Payments draws
  // OwnerPaymentsView and TenantPaymentsView, so those count as the tab screen too)
  function filesFor(screen_file) {
    const files = [screen_file];
    const feature_folder = screen_file.split('/').slice(0, 2).join('/');
    const text = fs.readFileSync(path.join(root, screen_file), 'utf8');
    const imports = text.match(/from '(\.[^']+)'/g) || [];
    imports.forEach((line) => {
      const relative = line.slice(6, -1);
      const resolved = path
        .relative(root, path.resolve(path.dirname(path.join(root, screen_file)), relative))
        .replace(/\\/g, '/');
      const file = resolved.endsWith('.js') ? resolved : resolved + '.js';
      if (
        file.startsWith(feature_folder + '/components/') &&
        fs.existsSync(path.join(root, file))
      ) {
        files.push(file);
      }
    });
    return files;
  }

  const tab_screens = Object.keys(navigation_map).filter(
    (route_name) => navigation_map[route_name].place === 'tab',
  );

  test('the map lists the tab screens', () => {
    expect(tab_screens.length).toBeGreaterThanOrEqual(6);
  });

  test.each(tab_screens)('%s does not pad with insets.bottom', (route_name) => {
    filesFor(navigation_map[route_name].file).forEach((file) => {
      const text = fs.readFileSync(path.join(root, file), 'utf8');
      // a sheet in a Modal sits over the tab bar, so it's the one place that still pads the inset
      if (/<Modal\b/.test(text)) {
        return;
      }
      if (/insets\.bottom/.test(text)) {
        throw new Error(
          file +
            ' is part of the ' +
            route_name +
            ' tab and uses insets.bottom. Use useScreenBottomPadding(true) from util/layout.js, the tab bar already pads the home indicator.',
        );
      }
    });
  });
});
