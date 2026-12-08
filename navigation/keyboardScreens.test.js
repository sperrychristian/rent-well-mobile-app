import fs from 'node:fs';
import path from 'node:path';
import { Keyboard, StyleSheet } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App, { forgetNavigationState } from '../App';
import { navigation_ref } from '../util/navigationRef';
import { keyboardEventNames } from '../util/keyboard';

// milestone 3 device fixes: the keyboard covered the message box on Android. these render the real
// App in the demo, fire the keyboard events, and check the screen's bottom padding grows with it.
// the guard at the end keeps KeyboardAvoidingView from coming back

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

let keyboard_listeners;

// every keyboard listener the app adds, by event name, so a test can fire them all at once
beforeEach(async () => {
  keyboard_listeners = {};
  const original = Keyboard.addListener.bind(Keyboard);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    keyboard_listeners[name] = keyboard_listeners[name] || new Set();
    keyboard_listeners[name].add(callback);
    const subscription = original(name, callback);
    return {
      remove: () => {
        keyboard_listeners[name].delete(callback);
        subscription.remove();
      },
    };
  });
  await AsyncStorage.clear();
  forgetNavigationState();
});

afterEach(() => {
  jest.restoreAllMocks();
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

// navigates by name, the same way a tap would
async function go(route_name, params) {
  act(() => navigation_ref.navigate(route_name, params));
  await settle();
}

// opens or closes the keyboard for every listener the app has right now
async function keyboard(kind, height) {
  const name = keyboardEventNames('ios')[kind];
  act(() => {
    (keyboard_listeners[name] || new Set()).forEach((callback) =>
      callback({ endCoordinates: { height: height, screenY: 844 - height }, duration: 0 }),
    );
  });
  await settle();
}

// the bottom padding on a view found by its testID
function bottomPaddingOf(test_id) {
  const style = StyleSheet.flatten(screen.getByTestId(test_id).props.style);
  return style.paddingBottom || 0;
}

describe('the keyboard never covers the field', () => {
  test('the message box lifts by the keyboard height and drops back when it closes', async () => {
    await startDemo('Demo as Tenant');
    await go('MessageThread', { conversationId: 'demo-convo-sam' });
    const closed = bottomPaddingOf('message-thread');
    await keyboard('show', 320);
    expect(bottomPaddingOf('message-thread')).toBeGreaterThanOrEqual(closed + 320 - 34);
    // the message box is still on screen and typeable
    expect(screen.getByLabelText('Message')).toBeTruthy();
    await keyboard('hide', 0);
    expect(bottomPaddingOf('message-thread')).toBe(closed);
  });

  test('the work order form lifts by the whole keyboard height', async () => {
    await startDemo('Demo as Landlord');
    await go('NewWorkOrder');
    const closed = bottomPaddingOf('work-order-form');
    await keyboard('show', 300);
    expect(bottomPaddingOf('work-order-form')).toBe(closed + 300);
    await keyboard('hide', 0);
    expect(bottomPaddingOf('work-order-form')).toBe(closed);
  });
});

describe('KeyboardAvoidingView stays gone', () => {
  // every .js file under a folder, tests left out
  function jsFiles(folder) {
    const found = [];
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        found.push(...jsFiles(full));
      } else if (entry.name.endsWith('.js') && !entry.name.endsWith('.test.js')) {
        found.push(full);
      }
    }
    return found;
  }

  test('nothing under features/ or components/ imports it from react-native', () => {
    const root = path.join(__dirname, '..');
    const offenders = [
      ...jsFiles(path.join(root, 'features')),
      ...jsFiles(path.join(root, 'components')),
    ]
      .filter((file) => {
        const text = fs.readFileSync(file, 'utf8');
        const imports = text.match(/import\s*\{[^}]*\}\s*from\s*'react-native'/g) || [];
        return imports.some((line) => /\bKeyboardAvoidingView\b/.test(line));
      })
      .map((file) => path.relative(root, file));
    if (offenders.length > 0) {
      throw new Error(
        'Use components/forms/KeyboardAvoider instead of KeyboardAvoidingView in: ' +
          offenders.join(', '),
      );
    }
  });
});
