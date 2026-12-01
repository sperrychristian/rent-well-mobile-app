import { Text } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import NetInfo from '@react-native-community/netinfo';
import ErrorBoundary from './ErrorBoundary';
import ConnectionBanner, { bannerText, maintenance_banner_ms } from './ConnectionBanner';
import { apiRequest } from '../util/api';

// Phase 2 hardening: the friendly error screen, the offline and maintenance line, and the API's
// maintenance answer reaching it

jest.mock('react-native-safe-area-context', () => {
  const { createContext } = require('react');
  const insets = { top: 20, right: 0, bottom: 0, left: 0 };
  return { useSafeAreaInsets: () => insets, SafeAreaInsetsContext: createContext(insets) };
});

let log_spy;
beforeEach(() => {
  log_spy = jest.spyOn(console, 'log').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  log_spy.mockRestore();
  console.error.mockRestore();
});

describe('ErrorBoundary', () => {
  test('a screen that throws shows the friendly screen, and Try Again draws it again', () => {
    let should_throw = true;
    function Flaky() {
      if (should_throw) {
        throw new Error('secret detail 123');
      }
      return <Text>All good</Text>;
    }
    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>,
    );
    expect(screen.getByText('Something went wrong')).toBeTruthy();
    expect(screen.queryByText(/secret detail/)).toBeNull();
    expect(JSON.stringify(log_spy.mock.calls)).not.toContain('secret detail');
    should_throw = false;
    fireEvent.press(screen.getByText('Try Again'));
    expect(screen.getByText('All good')).toBeTruthy();
  });
});

describe('ConnectionBanner', () => {
  test('the words for offline and for maintenance', () => {
    expect(bannerText(true, false)).toMatch(/offline/);
    expect(bannerText(false, true)).toMatch(/short update/);
    expect(bannerText(false, false)).toBe('');
  });

  test('offline shows the line for a signed-in account, and never in the demo', async () => {
    let listener = null;
    NetInfo.addEventListener.mockImplementation((callback) => {
      listener = callback;
      return () => {};
    });
    const view = render(
      <ConnectionBanner active>
        <Text>Screen</Text>
      </ConnectionBanner>,
    );
    expect(screen.queryByText(/offline/)).toBeNull();
    act(() => listener({ isConnected: false, isInternetReachable: false }));
    expect(screen.getByText(/You're offline/)).toBeTruthy();
    expect(screen.getByText('Screen')).toBeTruthy();
    act(() => listener({ isConnected: true, isInternetReachable: true }));
    expect(screen.queryByText(/offline/)).toBeNull();
    view.unmount();

    render(
      <ConnectionBanner active={false}>
        <Text>Demo screen</Text>
      </ConnectionBanner>,
    );
    expect(screen.getByText('Demo screen')).toBeTruthy();
  });

  test('a 503 from the API shows the maintenance line for a minute', async () => {
    jest.useFakeTimers();
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://api.rent-well.test';
    const saved_fetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 503,
      headers: { get: () => null },
      text: async () => '',
    }));
    render(
      <ConnectionBanner active>
        <Text>Screen</Text>
      </ConnectionBanner>,
    );
    await act(async () => {
      await apiRequest('POST', '/expenses', { body: {} }).catch(() => {});
    });
    expect(screen.getByText(/short update/)).toBeTruthy();
    act(() => jest.advanceTimersByTime(maintenance_banner_ms + 10));
    expect(screen.queryByText(/short update/)).toBeNull();
    global.fetch = saved_fetch;
    jest.useRealTimers();
  });
});
