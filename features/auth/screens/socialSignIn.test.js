import { Platform, Alert } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App, { forgetNavigationState } from '../../../App';
import { navigation_ref } from '../../../util/navigationRef';
import { setGoogleLibrary } from '../../../util/googleAuth';
import { apple_user_key } from '../../../util/appleAuth';
import {
  seededApi,
  uninstallFakeApi,
  signInAs,
  test_password,
  test_session_key,
} from '../../../scripts/testing/fakeApi';

// Phase 3 on the real App against the fake API: the Apple and Google buttons, an existing account, a new one
// through Finish Your Account, the email collision, a cancel, an expired sign up, Google sign out on log out,
// a revoked Apple id at launch, Sign-in methods in Settings, and Delete My Account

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
jest.mock('expo-crypto', () => ({
  getRandomBytes: jest.fn(() => new Uint8Array(32).fill(7)),
  digestStringAsync: jest.fn(async (algorithm, text) => 'hashed-' + text),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
}));
jest.mock('expo-apple-authentication', () => {
  const { Pressable, Text } = require('react-native');
  return {
    isAvailableAsync: jest.fn(async () => true),
    signInAsync: jest.fn(),
    getCredentialStateAsync: jest.fn(async () => 1),
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    AppleAuthenticationCredentialState: { REVOKED: 0, AUTHORIZED: 1 },
    AppleAuthenticationButtonType: { SIGN_IN: 0 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 2 },
    AppleAuthenticationButton: (props) => (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign in with Apple"
        onPress={props.onPress}
      >
        <Text>Sign in with Apple</Text>
      </Pressable>
    ),
  };
});

jest.setTimeout(30000);

const Apple = jest.requireMock('expo-apple-authentication');
let server;
let google;
let google_next;

async function settle(rounds) {
  for (let index = 0; index < (rounds || 8); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function route() {
  return navigation_ref.getCurrentRoute().name;
}

async function launch(route_name) {
  forgetNavigationState();
  render(<App />);
  await settle(10);
  if (route_name && route() !== route_name) {
    act(() => navigation_ref.navigate(route_name));
    await settle();
  }
}

async function press(label) {
  fireEvent.press(screen.getByLabelText(label));
  await settle(10);
}

function type(label, text) {
  fireEvent.changeText(screen.getByLabelText(label), text);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  Platform.OS = 'ios';
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web.apps.googleusercontent.com';
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = '123-abc.apps.googleusercontent.com';
  // milestone 3 follow-ups: Apple is behind its own switch now (constants/features.js)
  process.env.EXPO_PUBLIC_APPLE_SIGN_IN = 'true';
  server = seededApi();
  google_next = { type: 'success', data: { idToken: 'google:new.person@example.com:New Person' } };
  google = {
    statusCodes: { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED' },
    GoogleSignin: {
      configure: jest.fn(),
      hasPlayServices: jest.fn(async () => true),
      signIn: jest.fn(async () => google_next),
      signOut: jest.fn(async () => null),
    },
  };
  setGoogleLibrary(google);
  Apple.signInAsync.mockReset();
  Apple.getCredentialStateAsync.mockReset();
  Apple.getCredentialStateAsync.mockResolvedValue(1);
  jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
    const list = buttons || [];
    const picked = list[list.length - 1];
    if (picked && picked.onPress) {
      picked.onPress();
    }
  });
});

afterEach(() => {
  Alert.alert.mockRestore();
  uninstallFakeApi();
  setGoogleLibrary(null);
});

describe('the buttons', () => {
  test('both show under the Log In form on iOS', async () => {
    await launch('Login');
    expect(screen.getByLabelText('Sign in with Apple')).toBeTruthy();
    expect(screen.getByLabelText('Continue with Google')).toBeTruthy();
    expect(screen.getByLabelText('Log In')).toBeTruthy();
  });

  test('Apple is hidden on Android, Google is hidden without its client ids', async () => {
    Platform.OS = 'android';
    // milestone 3 follow-ups: Android only needs the web client id, so it's that one that goes
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    await launch('Login');
    expect(screen.queryByLabelText('Sign in with Apple')).toBeNull();
    expect(screen.queryByLabelText('Continue with Google')).toBeNull();
    expect(screen.queryByText('or')).toBeNull();
  });
});

describe('Google', () => {
  test('an account with Google linked signs straight in', async () => {
    server.state.identities['owner-taylor'] = [
      {
        provider: 'google',
        sub: 'g-taylor.g@example.com',
        email: 'taylor.g@example.com',
        isPrivateEmail: false,
      },
    ];
    google_next = { type: 'success', data: { idToken: 'google:taylor.g@example.com:Taylor' } };
    await launch('Login');
    await press('Continue with Google');
    expect(route()).toBe('Dashboard');
    expect(server.callsTo('POST', '/auth/google')[0].body).toEqual({
      idToken: 'google:taylor.g@example.com:Taylor',
    });
  });

  test('a new person finishes setup as a landlord and lands on the dashboard', async () => {
    await launch('Login');
    await press('Continue with Google');
    expect(route()).toBe('FinishSetup');
    expect(screen.getByLabelText('Email').props.value).toBe('new.person@example.com');
    expect(screen.getByLabelText('Your name').props.value).toBe('New Person');
    await press('Finish Setup');
    expect(screen.getByText('Pick landlord or tenant.')).toBeTruthy();
    fireEvent.press(screen.getByLabelText("I'm a landlord"));
    await press('Finish Setup');
    expect(route()).toBe('Dashboard');
    const body = server.callsTo('POST', '/auth/social/complete')[0].body;
    expect(body).toMatchObject({ role: 'owner', name: 'New Person' });
    expect(body.signupToken).toMatch(/^signup-/);
    // the signup token was only in memory, nothing about it is on the phone
    const everything = JSON.stringify(await AsyncStorage.multiGet(await AsyncStorage.getAllKeys()));
    expect(everything).not.toContain(body.signupToken);
  });

  test('a new tenant needs a good invite code', async () => {
    await launch('RegisterTenant');
    await press('Continue with Google');
    fireEvent.press(screen.getByLabelText("I'm a tenant with an invite code"));
    await press('Finish Setup');
    expect(screen.getByText('Enter the invite code from your landlord.')).toBeTruthy();
    type('Invite code', 'k7m2-qx9p');
    await press('Finish Setup');
    expect(route()).toBe('TenantHome');
  });

  test('an email that already has a password account says to log in and link it', async () => {
    google_next = { type: 'success', data: { idToken: 'google:taylor@example.com:Taylor' } };
    await launch('Login');
    await press('Continue with Google');
    expect(route()).toBe('Login');
    expect(
      screen.getAllByText(/Log in with your password, then link this sign in from Settings/).length,
    ).toBeGreaterThan(0);
  });

  test('closing the Google sheet is quiet', async () => {
    google_next = { type: 'cancelled', data: null };
    await launch('Login');
    await press('Continue with Google');
    expect(route()).toBe('Login');
    expect(screen.queryByText(/didn't work/)).toBeNull();
    expect(server.callsTo('POST', '/auth/google')).toHaveLength(0);
  });

  test('a sign up that expired goes back to Log In and says so', async () => {
    await launch('Login');
    await press('Continue with Google');
    Object.keys(server.state.signup_tokens).forEach((token) => {
      server.state.signup_tokens[token].expires = 0;
    });
    fireEvent.press(screen.getByLabelText("I'm a landlord"));
    await press('Finish Setup');
    expect(route()).toBe('Login');
    expect(screen.getAllByText(/expired/).length).toBeGreaterThan(0);
  });

  test('log out signs out of Google too', async () => {
    await signInAs(server, 'owner-taylor');
    await launch();
    expect(route()).toBe('Dashboard');
    act(() => navigation_ref.navigate('Settings'));
    await settle();
    fireEvent.press(screen.getAllByLabelText(/Log Out/)[0]);
    await settle(10);
    expect(google.GoogleSignin.signOut).toHaveBeenCalled();
  });
});

describe('a social-only account', () => {
  test('a password log in gets the normal wrong email or password words', async () => {
    server.state.users['owner-jamie'].password = null;
    server.state.identities['owner-jamie'] = [
      {
        provider: 'google',
        sub: 'g-jamie@example.com',
        email: 'jamie@example.com',
        isPrivateEmail: false,
      },
    ];
    await launch('Login');
    type('Email', 'jamie@example.com');
    type('Password', 'anything-at-all');
    await press('Log In');
    expect(screen.getAllByText("That email or password isn't right.").length).toBeGreaterThan(0);
    expect(route()).toBe('Login');
  });
});

describe('Apple', () => {
  test('the first sign in sends the name and email, and a Hide My Email address reads Hidden by Apple', async () => {
    Apple.signInAsync.mockResolvedValueOnce({
      identityToken: 'apple:sub-77:x',
      authorizationCode: 'code',
      fullName: { givenName: 'Robin', familyName: 'Hale' },
      email: 'abc@privaterelay.appleid.com',
      user: 'sub-77',
    });
    await launch('Login');
    await press('Sign in with Apple');
    expect(route()).toBe('FinishSetup');
    const body = server.callsTo('POST', '/auth/apple')[0].body;
    expect(body.fullName).toEqual({ givenName: 'Robin', familyName: 'Hale' });
    expect(body.email).toBe('abc@privaterelay.appleid.com');
    expect(body.rawNonce).toMatch(/^[0-9a-f]{64}$/);
    expect(Apple.signInAsync.mock.calls[0][0].nonce).toBe('hashed-' + body.rawNonce);
    expect(screen.getByLabelText('Your name').props.value).toBe('Robin Hale');
    expect(screen.getByLabelText('Email').props.value).toBe('Hidden by Apple');
  });

  test('closing the Apple sheet is quiet', async () => {
    const cancel = new Error('canceled');
    cancel.code = 'ERR_REQUEST_CANCELED';
    Apple.signInAsync.mockRejectedValueOnce(cancel);
    await launch('Login');
    await press('Sign in with Apple');
    expect(route()).toBe('Login');
    expect(server.callsTo('POST', '/auth/apple')).toHaveLength(0);
  });

  test('an Apple id that was revoked in iOS Settings signs out at launch', async () => {
    await signInAs(server, 'owner-taylor');
    await AsyncStorage.setItem(apple_user_key, 'sub-77');
    Apple.getCredentialStateAsync.mockResolvedValue(0);
    await launch();
    expect(route()).toBe('Login');
    expect(await AsyncStorage.getItem(test_session_key)).toBeNull();
  });
});

describe('Settings', () => {
  test('linking a Google account with another email asks for the password, then unlink it', async () => {
    google_next = { type: 'success', data: { idToken: 'google:taylor.work@example.com:Taylor' } };
    await signInAs(server, 'owner-taylor');
    await launch();
    act(() => navigation_ref.navigate('Settings'));
    await settle();
    expect(screen.getByText('Sign-in methods')).toBeTruthy();
    await press('Link Google');
    // the first try goes without it, the server says PASSWORD_REQUIRED, and the box shows
    expect(server.callsTo('POST', '/me/identities/google')[0].body).toEqual({
      idToken: 'google:taylor.work@example.com:Taylor',
    });
    type('Current password', 'not-it');
    await press('Confirm Password');
    expect(screen.getByText("That password isn't right.")).toBeTruthy();
    type('Current password', test_password);
    await press('Confirm Password');
    // the same Google answer went again, the sheet didn't show twice
    expect(google.GoogleSignin.signIn).toHaveBeenCalledTimes(1);
    expect(server.callsTo('POST', '/me/identities/google')[2].body).toEqual({
      idToken: 'google:taylor.work@example.com:Taylor',
      currentPassword: test_password,
    });
    expect(screen.getByText('taylor.work@example.com')).toBeTruthy();
    await press('Unlink Google');
    expect(server.callsTo('DELETE', '/me/identities/google')).toHaveLength(1);
    expect(screen.queryByText('taylor.work@example.com')).toBeNull();
  });

  test("a Google account with the account's own email links without a password", async () => {
    google_next = { type: 'success', data: { idToken: 'google:taylor@example.com:Taylor' } };
    await signInAs(server, 'owner-taylor');
    await launch();
    act(() => navigation_ref.navigate('Settings'));
    await settle();
    await press('Link Google');
    expect(screen.queryByLabelText('Current password')).toBeNull();
    // linked: the row now offers Unlink, after one request with no password
    expect(screen.getByLabelText('Unlink Google')).toBeTruthy();
    expect(server.callsTo('POST', '/me/identities/google')).toHaveLength(1);
    expect(server.callsTo('POST', '/me/identities/google')[0].body.currentPassword).toBeUndefined();
  });

  test('a Google-only account cannot unlink its last way in, and has no password to change', async () => {
    server.state.users['owner-jamie'].password = null;
    server.state.identities['owner-jamie'] = [
      {
        provider: 'google',
        sub: 'g-jamie@example.com',
        email: 'jamie@example.com',
        isPrivateEmail: false,
      },
    ];
    await signInAs(server, 'owner-jamie');
    await launch();
    act(() => navigation_ref.navigate('Settings'));
    await settle();
    expect(
      screen.getByText("It's your only way to sign in, so it can't be unlinked."),
    ).toBeTruthy();
    expect(screen.getByText(/no password to change or reset/)).toBeTruthy();
    await press('Unlink Google');
    expect(server.callsTo('DELETE', '/me/identities/google')).toHaveLength(0);
  });

  test('Delete My Account deletes, clears the phone, and opens on Welcome', async () => {
    await signInAs(server, 'owner-jamie');
    await AsyncStorage.setItem('rent_well_extras_owner-jamie', '{"trips":[]}');
    await launch();
    act(() => navigation_ref.navigate('Settings'));
    await settle();
    await press('Delete My Account');
    expect(server.callsTo('DELETE', '/me')).toHaveLength(1);
    expect(await AsyncStorage.getItem(test_session_key)).toBeNull();
    expect(await AsyncStorage.getItem('rent_well_extras_owner-jamie')).toBeNull();
    expect(google.GoogleSignin.signOut).toHaveBeenCalled();
    expect(route()).toBe('Welcome');
  });

  test('a landlord with tenants still living there is told why it was refused', async () => {
    await signInAs(server, 'owner-taylor');
    await launch();
    act(() => navigation_ref.navigate('Settings'));
    await settle();
    await press('Delete My Account');
    expect(screen.getByText(/End their tenancies first/)).toBeTruthy();
    expect(route()).toBe('Settings');
    expect(await AsyncStorage.getItem(test_session_key)).not.toBeNull();
  });
});

// milestone 3 follow-ups: Google and Apple only show when their flags in constants/features.js are on, and
// with both off there's no "or" line, no gap, no Sign-in methods card, and nothing about a setup
describe('every flag combination', () => {
  // sets the two flags the way a build would: the eas.json placeholder for Google off, the switch for Apple
  function setFlags(google_on, apple_on) {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = google_on
      ? 'web.apps.googleusercontent.com'
      : 'REPLACE_WITH_GOOGLE_WEB_CLIENT_ID.apps.googleusercontent.com';
    process.env.EXPO_PUBLIC_APPLE_SIGN_IN = apple_on ? 'true' : '';
  }

  const combinations = [
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ];

  describe.each(['Login', 'RegisterOwner', 'RegisterTenant'])('%s', (route_name) => {
    test.each(combinations)('Google %s, Apple %s', async (google_on, apple_on) => {
      setFlags(google_on, apple_on);
      await launch(route_name);
      expect(route()).toBe(route_name);
      expect(!!screen.queryByLabelText('Continue with Google')).toBe(google_on);
      expect(!!screen.queryByLabelText('Sign in with Apple')).toBe(apple_on);
      expect(!!screen.queryByText('or', { includeHiddenElements: true })).toBe(
        google_on || apple_on,
      );
      expect(screen.queryByText(/not set up|isn't set up/i)).toBeNull();
    });
  });

  test.each(combinations)(
    'Settings: Google %s, Apple %s shows the card only with something to link',
    async (google_on, apple_on) => {
      setFlags(google_on, apple_on);
      await signInAs(server, 'owner-jamie');
      await launch();
      act(() => navigation_ref.navigate('Settings'));
      await settle();
      expect(!!screen.queryByText('Sign-in methods')).toBe(google_on || apple_on);
      expect(!!screen.queryByLabelText('Link Google')).toBe(google_on);
      expect(!!screen.queryByLabelText('Link Apple')).toBe(apple_on);
      expect(server.callsTo('GET', '/me/identities').length > 0).toBe(google_on || apple_on);
      // deleting an email-only account still works with both off
      expect(screen.getByLabelText('Delete My Account')).toBeTruthy();
      expect(screen.queryByText(/not set up|isn't set up/i)).toBeNull();
    },
  );

  test('an email-only account deletes with Google and Apple both off, and Google is never touched', async () => {
    setFlags(false, false);
    await signInAs(server, 'owner-jamie');
    await launch();
    act(() => navigation_ref.navigate('Settings'));
    await settle();
    await press('Delete My Account');
    expect(server.callsTo('DELETE', '/me')).toHaveLength(1);
    expect(google.GoogleSignin.signOut).not.toHaveBeenCalled();
    expect(route()).toBe('Welcome');
  });
});
