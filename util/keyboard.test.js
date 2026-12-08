import { Keyboard, Platform, StyleSheet, Text } from 'react-native';
import { render, renderHook, act, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  keyboardEventNames,
  keyboardHeightFrom,
  keyboardPadding,
  scrollDeltaFor,
  useKeyboardHeight,
} from './keyboard';
import KeyboardAvoider, { baseBottomPadding } from '../components/forms/KeyboardAvoider';

// milestone 3 device fixes: the keyboard hook and the wrapper that replaced KeyboardAvoidingView

let listeners;
let removed;

// I swap Keyboard.addListener for one that remembers each callback, so a test can fire the events
beforeEach(() => {
  listeners = {};
  removed = [];
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    listeners[name] = callback;
    return { remove: () => removed.push(name) };
  });
});

afterEach(() => {
  jest.restoreAllMocks();
});

// fires a keyboard event with a height, the way React Native sends it
function fire(name, height) {
  act(() => {
    listeners[name]({ endCoordinates: { height: height, screenY: 800 - height } });
  });
}

describe('keyboard helpers', () => {
  test('iOS listens to the will events, Android to the did events', () => {
    expect(keyboardEventNames('ios')).toEqual({
      show: 'keyboardWillShow',
      hide: 'keyboardWillHide',
    });
    expect(keyboardEventNames('android')).toEqual({
      show: 'keyboardDidShow',
      hide: 'keyboardDidHide',
    });
  });

  test('the height comes from endCoordinates, anything odd is 0', () => {
    expect(keyboardHeightFrom({ endCoordinates: { height: 300 } })).toBe(300);
    expect(keyboardHeightFrom({ endCoordinates: { height: -5 } })).toBe(0);
    expect(keyboardHeightFrom(null)).toBe(0);
    expect(keyboardHeightFrom({})).toBe(0);
  });

  test('padding is 0 while the keyboard is closed, even with an extra offset', () => {
    expect(keyboardPadding(0, 34, 'ios', 20)).toBe(0);
    expect(keyboardPadding(0, 48, 'android')).toBe(0);
  });

  test('iOS takes the home indicator inset off when the content already pads it', () => {
    expect(keyboardPadding(336, 34, 'ios')).toBe(302);
    expect(keyboardPadding(336, 34, 'ios', 0, false)).toBe(336);
    expect(keyboardPadding(336, 34, 'ios', 10)).toBe(312);
  });

  test("Android's height is already above the navigation bar", () => {
    // the bar the content pads for is the part the reported height left out
    expect(keyboardPadding(280, 48, 'android')).toBe(280);
    expect(keyboardPadding(280, 48, 'android', 0, false)).toBe(328);
  });

  test('scrollDeltaFor scrolls just enough to show the field, and not at all when it shows', () => {
    // the view is 0 to 400, a field at 380 to 420 needs 20 plus the 24 margin
    expect(scrollDeltaFor(0, 400, 380, 40, 24)).toBe(44);
    // already in view
    expect(scrollDeltaFor(0, 400, 100, 40, 24)).toBe(0);
    // above the view, it scrolls back up
    expect(scrollDeltaFor(100, 400, 90, 40, 24)).toBe(-34);
    // taller than the view: line up the top instead of the bottom
    expect(scrollDeltaFor(0, 200, 150, 500, 24)).toBe(126);
  });

  test('baseBottomPadding reads paddingBottom, then paddingVertical, then padding', () => {
    expect(baseBottomPadding({ paddingBottom: 8, padding: 2 })).toBe(8);
    expect(baseBottomPadding([{ padding: 2 }, { paddingVertical: 6 }])).toBe(6);
    expect(baseBottomPadding({ padding: 4 })).toBe(4);
    expect(baseBottomPadding(null)).toBe(0);
  });
});

describe('useKeyboardHeight', () => {
  test('goes up on show and back to 0 on hide', () => {
    const names = keyboardEventNames(Platform.OS);
    const { result } = renderHook(() => useKeyboardHeight());
    expect(result.current).toBe(0);
    fire(names.show, 310);
    expect(result.current).toBe(310);
    fire(names.hide, 0);
    expect(result.current).toBe(0);
  });

  test('removes both listeners when the screen goes away', () => {
    const names = keyboardEventNames(Platform.OS);
    const { unmount } = renderHook(() => useKeyboardHeight());
    unmount();
    expect(removed.sort()).toEqual([names.hide, names.show].sort());
  });

  test('Android uses the did events', () => {
    const original = Platform.OS;
    Platform.OS = 'android';
    try {
      const { result } = renderHook(() => useKeyboardHeight());
      expect(listeners.keyboardDidShow).toBeTruthy();
      fire('keyboardDidShow', 280);
      expect(result.current).toBe(280);
      fire('keyboardDidHide', 0);
      expect(result.current).toBe(0);
    } finally {
      Platform.OS = original;
    }
  });
});

describe('KeyboardAvoider', () => {
  const metrics = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  };

  // renders inside a provider with a 34 point home indicator, like a notched iPhone
  function renderWithInsets(element) {
    return render(<SafeAreaProvider initialMetrics={metrics}>{element}</SafeAreaProvider>);
  }

  // the bottom padding the wrapper draws right now
  function bottomPadding() {
    return StyleSheet.flatten(screen.getByTestId('avoider').props.style).paddingBottom;
  }

  test('keeps its own padding while closed and adds the keyboard when it opens', () => {
    const names = keyboardEventNames(Platform.OS);
    renderWithInsets(
      <KeyboardAvoider testID="avoider" style={{ flex: 1, paddingBottom: 12 }}>
        <Text>Field</Text>
      </KeyboardAvoider>,
    );
    expect(bottomPadding()).toBe(12);
    fire(names.show, 300);
    // jest runs as iOS: 300 minus the 34 the content already pads
    expect(bottomPadding()).toBe(12 + 300 - 34);
    fire(names.hide, 0);
    expect(bottomPadding()).toBe(12);
  });

  test('a sheet that does not pad the inset gets the whole keyboard', () => {
    const names = keyboardEventNames(Platform.OS);
    renderWithInsets(
      <KeyboardAvoider testID="avoider" style={{ flex: 1 }} content_pads_inset={false}>
        <Text>Field</Text>
      </KeyboardAvoider>,
    );
    expect(bottomPadding()).toBeUndefined();
    fire(names.show, 300);
    expect(bottomPadding()).toBe(300);
  });
});

test('the wrapper works with no safe area provider at all (a sheet rendered on its own)', () => {
  const names = keyboardEventNames(Platform.OS);
  render(
    <KeyboardAvoider testID="avoider" style={{ flex: 1 }}>
      <Text>Field</Text>
    </KeyboardAvoider>,
  );
  fire(names.show, 250);
  expect(StyleSheet.flatten(screen.getByTestId('avoider').props.style).paddingBottom).toBe(250);
});
