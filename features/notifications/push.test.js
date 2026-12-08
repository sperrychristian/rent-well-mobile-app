import { Platform } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App, { forgetNavigationState } from '../../App';
import { navigation_ref } from '../../util/navigationRef';
import { routeForPush, storesForPush, push_types } from './utils/pushRoutes';
import { preferenceRows, permissionWords, testPushWords } from './utils/notificationHelpers';
import {
  isPushSupported,
  pushUnavailableReason,
  permissionState,
  registerThisPhone,
  unregisterThisPhone,
  registeredToken,
  phoneTimeZone,
  resetPushState,
} from '../../util/push';
import { clearHeldPushTap, pushAskedKey } from './components/PushManager';
import { runLogoutTasks } from '../../util/logoutTasks';
import { setAuthToken, clearAuthToken } from '../../util/authToken';
import {
  seededApi,
  uninstallFakeApi,
  signInAs,
  test_password,
} from '../../scripts/testing/fakeApi';

// Phase 5: push notifications against the fake API: where every data.type opens (data.event never matters),
// the token with the phone's time zone and its removal on log out, a "Don't Allow", the preference switches,
// the test push, a cold start tap, and a tap that comes in signed out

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
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    executionEnvironment: 'standalone',
    expoConfig: { extra: { eas: { projectId: 'project-1234' } } },
  },
}));

jest.setTimeout(30000);

const Notifications = jest.requireMock('expo-notifications');
const Device = jest.requireMock('expo-device');
const mock_constants = jest.requireMock('expo-constants').default;

async function settle(rounds) {
  for (let index = 0; index < (rounds || 8); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function wait(ms) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
  await settle();
}

function route() {
  return navigation_ref.getCurrentRoute().name;
}

function tapResponse(data, id) {
  return {
    notification: { request: { identifier: id || 'push-1', content: { data: data } } },
    actionIdentifier: 'default',
  };
}

function allowPush(state) {
  Notifications.getPermissionsAsync.mockResolvedValue(
    state === 'granted'
      ? { granted: true, status: 'granted', canAskAgain: true }
      : state === 'denied'
        ? { granted: false, status: 'denied', canAskAgain: false }
        : { granted: false, status: 'undetermined', canAskAgain: true },
  );
}

const original_os = Platform.OS;

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  resetPushState();
  clearHeldPushTap();
  Platform.OS = 'ios';
  Device.isDevice = true;
  mock_constants.executionEnvironment = 'standalone';
  mock_constants.expoConfig = { extra: { eas: { projectId: 'project-1234' } } };
  // milestone 3 follow-ups: push is behind a build switch now (constants/features.js), these tests are
  // the switch-on behavior, and pushSwitch.test.js covers it off
  process.env.EXPO_PUBLIC_PUSH_ENABLED = 'true';
  allowPush('undetermined');
  Notifications.getLastNotificationResponseAsync.mockResolvedValue(null);
});

afterEach(() => {
  uninstallFakeApi();
  clearAuthToken();
});

afterAll(() => {
  Platform.OS = original_os;
  Device.isDevice = false;
});

describe('where a tap opens', () => {
  test('every type in the contract, for each role, with its ids', () => {
    expect(routeForPush({ type: 'message', conversationId: 'c1' }, 'tenant')).toEqual({
      route_name: 'MessageThread',
      params: { conversationId: 'c1' },
    });
    expect(routeForPush({ type: 'work_order', workOrderId: 'w1' }, 'owner')).toEqual({
      route_name: 'WorkOrderDetail',
      params: { workOrderId: 'w1' },
    });
    expect(routeForPush({ type: 'work_order', workOrderId: 'w1' }, 'tenant')).toEqual({
      route_name: 'RequestDetail',
      params: { workOrderId: 'w1' },
    });
    expect(routeForPush({ type: 'rent_due', tenancyId: 't1', chargeId: 'ch1' }, 'tenant')).toEqual({
      route_name: 'Payments',
      params: undefined,
    });
    expect(
      routeForPush({ type: 'rent_due', screen: 'payments', tenancyId: 't1' }, 'tenant').route_name,
    ).toBe('Payments');
    expect(routeForPush({ type: 'rent_overdue', tenancyId: 't1' }, 'tenant').route_name).toBe(
      'Payments',
    );
    // the owner's daily digest has no ids
    expect(routeForPush({ type: 'rent_overdue', overdueCount: 2 }, 'owner').route_name).toBe(
      'Payments',
    );
    expect(routeForPush({ type: 'payment', paymentId: 'p1', tenancyId: 't1' }, 'owner')).toEqual({
      route_name: 'PaymentDetail',
      params: { paymentId: 'p1' },
    });
    expect(routeForPush({ type: 'lease', tenancyId: 't1' }, 'owner')).toEqual({
      route_name: 'TenantLease',
      params: { tenancyId: 't1' },
    });
    expect(routeForPush({ type: 'lease', tenancyId: 't1' }, 'tenant').route_name).toBe(
      'TenantHome',
    );
    expect(routeForPush({ type: 'stripe_onboarding', status: 'ready' }, 'owner').route_name).toBe(
      'Settings',
    );
    expect(routeForPush({ type: 'test', event: 'push:test' }, 'owner')).toBeNull();
  });

  test('data.event is never used, the old event-as-type shape opens nothing', () => {
    const with_event = routeForPush(
      { type: 'payment', event: 'payment:returned', paymentId: 'p1' },
      'tenant',
    );
    expect(with_event.route_name).toBe('PaymentDetail');
    expect(routeForPush({ type: 'payment:returned', paymentId: 'p1' }, 'tenant')).toBeNull();
    expect(routeForPush(null, 'owner')).toBeNull();
    expect(push_types).toHaveLength(8);
  });

  test('each type reloads the data it changes', () => {
    expect(storesForPush({ type: 'message' })).toEqual(['messages']);
    expect(storesForPush({ type: 'work_order' })).toEqual(['orders']);
    expect(storesForPush({ type: 'payment' })).toEqual(['ledger']);
    expect(storesForPush({ type: 'rent_overdue' })).toEqual(['ledger']);
    expect(storesForPush({ type: 'lease' })).toEqual(['tenants', 'user']);
    expect(storesForPush({ type: 'stripe_onboarding' })).toEqual(['stripe']);
    expect(storesForPush({ type: 'test' })).toEqual([]);
  });
});

describe('this phone', () => {
  test('never in the demo, Expo Go, a simulator, or without the EAS project id', () => {
    expect(isPushSupported()).toBe(true);
    expect(pushUnavailableReason({ is_demo: true })).toBe('demo');
    Device.isDevice = false;
    expect(pushUnavailableReason()).toBe('simulator');
    Device.isDevice = true;
    mock_constants.executionEnvironment = 'storeClient';
    expect(pushUnavailableReason()).toBe('expo_go');
    mock_constants.executionEnvironment = 'standalone';
    mock_constants.expoConfig = { extra: { eas: { projectId: 'REPLACE_WITH_EAS_PROJECT_ID' } } };
    expect(pushUnavailableReason()).toBe('no_project');
  });

  test('registers the token with the platform and the IANA time zone, and log out removes it', async () => {
    const server = seededApi();
    const { session } = await signInAs(server, 'owner-taylor');
    setAuthToken(session.accessToken, session.expiresAt);
    allowPush('granted');
    const token = await registerThisPhone();
    expect(token).toBe('ExponentPushToken[test-phone]');
    expect(Notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: 'project-1234' });
    const saved = server.state.push_tokens.find((item) => item.token === token);
    expect(saved).toMatchObject({ platform: 'ios', user_id: 'owner-taylor' });
    expect(saved.time_zone).toBe(phoneTimeZone());
    expect(saved.time_zone).toMatch(/\//);
    await unregisterThisPhone();
    expect(server.state.push_tokens).toHaveLength(0);
    expect(registeredToken()).toBeNull();
    expect(Notifications.setBadgeCountAsync).toHaveBeenCalledWith(0);
  });

  test('a "Don\'t Allow" registers nothing and breaks nothing', async () => {
    const server = seededApi();
    const { session } = await signInAs(server, 'owner-taylor');
    setAuthToken(session.accessToken, session.expiresAt);
    allowPush('denied');
    expect(await permissionState()).toBe('denied');
    expect(await registerThisPhone()).toBeNull();
    expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(server.state.push_tokens).toHaveLength(0);
    await expect(unregisterThisPhone()).resolves.toBeUndefined();
  });

  test('a token request that throws is quiet', async () => {
    allowPush('granted');
    Notifications.getExpoPushTokenAsync.mockRejectedValueOnce(new Error('no aps entitlement'));
    expect(await registerThisPhone()).toBeNull();
  });
});

describe('in the app', () => {
  test('a signed-in landlord sees the explanation once, Turn On asks the system and registers', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    Notifications.requestPermissionsAsync.mockImplementationOnce(async () => {
      allowPush('granted');
      return { granted: true, status: 'granted' };
    });
    forgetNavigationState();
    render(<App />);
    await settle(12);
    // never before the explanation
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    await wait(1600);
    expect(screen.getByText('Turn on notifications?')).toBeTruthy();
    fireEvent.press(screen.getByText('Turn On'));
    await settle(12);
    expect(Notifications.requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(server.state.push_tokens.map((item) => item.user_id)).toEqual(['owner-taylor']);
    expect(await AsyncStorage.getItem(pushAskedKey('owner-taylor'))).toBe('yes');
    // log out unregisters while the session still works
    await act(async () => {
      await runLogoutTasks();
    });
    expect(server.state.push_tokens).toHaveLength(0);
  });

  test('Not Now never shows the system prompt, and the sheet stays gone', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    forgetNavigationState();
    render(<App />);
    await settle(12);
    await wait(1600);
    fireEvent.press(screen.getByText('Not Now'));
    await settle();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(screen.queryByText('Turn on notifications?')).toBeNull();
    expect(await AsyncStorage.getItem(pushAskedKey('owner-taylor'))).toBe('yes');
  });

  test('a tap that launched the app opens its screen', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    Notifications.getLastNotificationResponseAsync.mockResolvedValueOnce(
      tapResponse({ type: 'payment', event: 'payment:claimed', paymentId: 'pay-sam-partial' }),
    );
    forgetNavigationState();
    render(<App />);
    await settle(12);
    await wait(700);
    expect(route()).toBe('PaymentDetail');
    expect(navigation_ref.getCurrentRoute().params).toEqual({ paymentId: 'pay-sam-partial' });
    expect(Notifications.clearLastNotificationResponseAsync).toHaveBeenCalled();
  });

  test('a tap while signed out goes to Log In, then opens after signing in', async () => {
    const server = seededApi();
    const { email } = await signInAs(server, 'owner-taylor');
    await AsyncStorage.clear();
    Notifications.getLastNotificationResponseAsync.mockResolvedValueOnce(
      tapResponse({ type: 'payment', paymentId: 'pay-sam-partial', tenancyId: 'tenancy-sam' }),
    );
    forgetNavigationState();
    render(<App />);
    await settle(12);
    await wait(700);
    expect(route()).toBe('Login');
    fireEvent.changeText(screen.getByLabelText('Email'), email);
    fireEvent.changeText(screen.getByLabelText('Password'), test_password);
    fireEvent.press(screen.getByLabelText('Log In'));
    await settle(12);
    await wait(700);
    expect(route()).toBe('PaymentDetail');
  });

  test('the demo never asks and never registers', async () => {
    seededApi();
    forgetNavigationState();
    render(<App />);
    await settle(8);
    fireEvent.press(await screen.findByText('Try the Demo'));
    await settle();
    fireEvent.press(screen.getByLabelText('Demo as Landlord'));
    await settle(8);
    await wait(1600);
    expect(screen.queryByText('Turn on notifications?')).toBeNull();
    expect(Notifications.getPermissionsAsync).not.toHaveBeenCalled();
  });
});

describe('Settings, Notifications', () => {
  async function openScreen(server, user_id) {
    await signInAs(server, user_id);
    // the explanation was already answered, so it stays out of the way here
    await AsyncStorage.setItem(pushAskedKey(user_id), 'yes');
    forgetNavigationState();
    render(<App />);
    await settle(12);
    act(() => navigation_ref.navigate('Notifications'));
    await settle(10);
    expect(route()).toBe('Notifications');
  }

  test('the switches follow the server, a switch saves only what changed', async () => {
    const server = seededApi();
    await openScreen(server, 'owner-taylor');
    const overdue = screen.getByLabelText('Overdue rent');
    expect(overdue.props.value).toBe(true);
    fireEvent(overdue, 'valueChange', false);
    await settle();
    expect(server.state.notification_preferences['owner-taylor']).toMatchObject({
      rentReminders: false,
      messages: true,
    });
    expect(screen.getByLabelText('Overdue rent').props.value).toBe(false);
    // payment problems are shown as always on, with no switch
    expect(screen.getByText('Payment failed or returned')).toBeTruthy();
    expect(screen.getAllByText('Always on').length).toBe(1);
    expect(screen.queryByLabelText('Payment failed or returned')).toBeNull();
  });

  test('a switch that fails to save goes back and says so', async () => {
    const server = seededApi();
    await openScreen(server, 'owner-taylor');
    server.fetch.offline = true;
    fireEvent(screen.getByLabelText('Messages'), 'valueChange', false);
    await settle(12);
    expect(screen.getByLabelText('Messages').props.value).toBe(true);
    expect(screen.getByText('OK')).toBeTruthy();
  });

  test('denied shows the way to iPhone Settings', async () => {
    allowPush('denied');
    const server = seededApi();
    await openScreen(server, 'owner-taylor');
    expect(screen.getByText('Notifications are off for Rent Well')).toBeTruthy();
    expect(screen.getByLabelText('Open iPhone Settings')).toBeTruthy();
  });

  test('Send test notification says how many phones it went to', async () => {
    const server = seededApi();
    await openScreen(server, 'owner-taylor');
    fireEvent.press(screen.getByText('Send test notification'));
    await settle();
    expect(server.state.test_pushes).toBe(1);
    expect(screen.getByText('No phones are set up yet. Turn on notifications first.')).toBeTruthy();
  });

  test('the words for each role and state', () => {
    expect(preferenceRows('tenant').map((row) => row.label)).toEqual([
      'Messages',
      'Repair requests',
      'Payments',
      'Rent reminders',
      'Lease and home',
    ]);
    expect(preferenceRows('owner').map((row) => row.key)).toEqual([
      'messages',
      'workOrders',
      'payments',
      'rentReminders',
      'lease',
    ]);
    expect(permissionWords('unavailable', 'expo_go').detail).toMatch(/Expo Go/);
    expect(permissionWords('granted').detail).toMatch(/9pm and 8am/);
    expect(testPushWords(2)).toBe('Sent to 2 phones.');
    expect(testPushWords(1)).toBe('Sent to 1 phone.');
  });
});

// milestone 3 follow-ups: this build has no push credentials, so EXPO_PUBLIC_PUSH_ENABLED is off and push
// has to stay out of sight: no explanation sheet, no registration, no error, and a screen that says so
describe('with the push switch off', () => {
  beforeEach(() => {
    process.env.EXPO_PUBLIC_PUSH_ENABLED = 'false';
  });

  test('a real phone says disabled, and registering does nothing', async () => {
    allowPush('granted');
    expect(pushUnavailableReason()).toBe('disabled');
    expect(await registerThisPhone()).toBeNull();
    expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
  });

  test('a signed-in landlord never sees the explanation and nothing is registered', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    forgetNavigationState();
    render(<App />);
    await settle(12);
    await wait(1600);
    expect(screen.queryByText('Turn on notifications?')).toBeNull();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(Notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(server.state.push_tokens).toHaveLength(0);
  });

  test('Settings, Notifications says so, with no switches, no Turn On, and no test button', async () => {
    const server = seededApi();
    await signInAs(server, 'tenant-sam');
    forgetNavigationState();
    render(<App />);
    await settle(12);
    act(() => navigation_ref.navigate('Settings'));
    await settle(6);
    act(() => navigation_ref.navigate('Notifications'));
    await settle(10);
    expect(screen.getByText('No push notifications in this build')).toBeTruthy();
    expect(screen.queryByText('Send test notification')).toBeNull();
    expect(screen.queryByText('Turn On Notifications')).toBeNull();
    expect(screen.queryByLabelText('Messages')).toBeNull();
    expect(screen.queryByText(/not set up|error/i)).toBeNull();
    fireEvent.press(screen.getByText('Back to Settings'));
    await settle();
    expect(route()).toBe('Settings');
  });
});

describe('a registration that fails', () => {
  test('a token call that throws is swallowed, nothing reaches the screen', async () => {
    allowPush('granted');
    Notifications.getExpoPushTokenAsync.mockRejectedValueOnce(new Error('no FCM credentials'));
    await expect(registerThisPhone()).resolves.toBeNull();
  });

  test('a server that refuses the token is swallowed too', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    allowPush('granted');
    server.fetch.offline = true;
    await expect(registerThisPhone()).resolves.toBeNull();
    expect(server.state.push_tokens).toHaveLength(0);
  });
});
