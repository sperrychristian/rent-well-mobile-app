import { Platform } from 'react-native';
import {
  isGoogleAvailable,
  signInWithGoogle,
  signOutOfGoogle,
  setGoogleLibrary,
  isGoogleCancel,
} from './googleAuth';
import {
  isAppleAvailable,
  signInWithApple,
  isAppleCredentialRevoked,
  isAppleCancel,
  isAppleRelayEmail,
  displayEmail,
  makeRawNonce,
} from './appleAuth';
import { reversedClientId } from '../app.config';

// util/googleAuth.js and util/appleAuth.js with pretend libraries: when each one is available, the nonce,
// the first-time name, a cancel that stays quiet, friendly errors, sign out, and the revoked check

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { executionEnvironment: 'bare' },
}));
const mock_constants = jest.requireMock('expo-constants').default;

jest.mock('expo-crypto', () => ({
  getRandomBytes: jest.fn(() => new Uint8Array(32).map((_, index) => index)),
  digestStringAsync: jest.fn(async (algorithm, text) => 'sha256(' + text + ')'),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  CryptoEncoding: { HEX: 'hex' },
}));

jest.mock('expo-apple-authentication', () => ({
  isAvailableAsync: jest.fn(async () => true),
  signInAsync: jest.fn(),
  getCredentialStateAsync: jest.fn(),
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  AppleAuthenticationCredentialState: { REVOKED: 0, AUTHORIZED: 1, NOT_FOUND: 2 },
}));

const Apple = jest.requireMock('expo-apple-authentication');
const Crypto = jest.requireMock('expo-crypto');

function fakeGoogle(sign_in) {
  return {
    statusCodes: { SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED', PLAY_SERVICES_NOT_AVAILABLE: 'PSNA' },
    GoogleSignin: {
      configure: jest.fn(),
      hasPlayServices: jest.fn(async () => true),
      signIn: jest.fn(sign_in),
      signOut: jest.fn(async () => null),
    },
  };
}

const original_os = Platform.OS;

beforeEach(() => {
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = 'web-id.apps.googleusercontent.com';
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = '123-abc.apps.googleusercontent.com';
  // milestone 3 follow-ups: Apple is behind its own switch now (constants/features.js)
  process.env.EXPO_PUBLIC_APPLE_SIGN_IN = 'true';
  mock_constants.executionEnvironment = 'bare';
  Platform.OS = 'ios';
  jest.clearAllMocks();
});

afterAll(() => {
  Platform.OS = original_os;
  setGoogleLibrary(null);
});

describe('Google', () => {
  test('available only with the native module and both client ids, never in the demo or Expo Go', () => {
    setGoogleLibrary(fakeGoogle());
    expect(isGoogleAvailable()).toBe(true);
    expect(isGoogleAvailable({ is_demo: true })).toBe(false);
    mock_constants.executionEnvironment = 'storeClient';
    expect(isGoogleAvailable()).toBe(false);
    mock_constants.executionEnvironment = 'bare';
    delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    expect(isGoogleAvailable()).toBe(false);
  });

  test('a sign in configures once and gives back the ID token', async () => {
    const google = fakeGoogle(async () => ({
      type: 'success',
      data: {
        idToken: 'google:robin@example.com',
        user: { email: 'robin@example.com', name: 'Robin' },
      },
    }));
    setGoogleLibrary(google);
    const result = await signInWithGoogle();
    expect(result).toEqual({
      idToken: 'google:robin@example.com',
      email: 'robin@example.com',
      name: 'Robin',
    });
    await signInWithGoogle();
    expect(google.GoogleSignin.configure).toHaveBeenCalledTimes(1);
    expect(google.GoogleSignin.configure).toHaveBeenCalledWith({
      webClientId: 'web-id.apps.googleusercontent.com',
      iosClientId: '123-abc.apps.googleusercontent.com',
    });
  });

  test('closing the sheet is a quiet cancel, either way the library says it', async () => {
    setGoogleLibrary(fakeGoogle(async () => ({ type: 'cancelled', data: null })));
    expect(isGoogleCancel(await signInWithGoogle().catch((error) => error))).toBe(true);
    setGoogleLibrary(
      fakeGoogle(async () => {
        const error = new Error('cancelled');
        error.code = 'SIGN_IN_CANCELLED';
        throw error;
      }),
    );
    expect(isGoogleCancel(await signInWithGoogle().catch((error) => error))).toBe(true);
  });

  test('any other failure is a friendly message', async () => {
    setGoogleLibrary(
      fakeGoogle(async () => {
        throw new Error('DEVELOPER_ERROR 10');
      }),
    );
    const error = await signInWithGoogle().catch((caught) => caught);
    expect(isGoogleCancel(error)).toBe(false);
    expect(error.message).toBe("Google sign in didn't work. Try again, or use email.");
  });

  test('sign out reaches the library, even right after a relaunch', async () => {
    const google = fakeGoogle();
    setGoogleLibrary(google);
    await signOutOfGoogle();
    expect(google.GoogleSignin.signOut).toHaveBeenCalledTimes(1);
  });

  test('the iOS URL scheme is the iOS client id backwards', () => {
    expect(reversedClientId('123-abc.apps.googleusercontent.com')).toBe(
      'com.googleusercontent.apps.123-abc',
    );
    expect(reversedClientId('')).toBeNull();
  });
});

describe('Apple', () => {
  test('available only on iOS, outside the demo, when the phone supports it', async () => {
    expect(await isAppleAvailable()).toBe(true);
    expect(await isAppleAvailable({ is_demo: true })).toBe(false);
    Platform.OS = 'android';
    expect(await isAppleAvailable()).toBe(false);
    Platform.OS = 'ios';
    Apple.isAvailableAsync.mockResolvedValueOnce(false);
    expect(await isAppleAvailable()).toBe(false);
  });

  test('a fresh raw nonce, its SHA256 goes to Apple, the raw one and the first-time name come back', async () => {
    Apple.signInAsync.mockResolvedValueOnce({
      identityToken: 'apple:sub-1:robin@privaterelay.appleid.com',
      authorizationCode: 'code-1',
      fullName: { givenName: 'Robin', familyName: 'Hale' },
      email: 'robin@privaterelay.appleid.com',
      user: 'sub-1',
    });
    const result = await signInWithApple();
    const raw = makeRawNonce();
    expect(raw).toMatch(/^[0-9a-f]{64}$/);
    expect(result.rawNonce).toBe(raw);
    expect(Crypto.digestStringAsync).toHaveBeenCalledWith('SHA-256', raw, { encoding: 'hex' });
    const options = Apple.signInAsync.mock.calls[0][0];
    expect(options.nonce).toBe('sha256(' + raw + ')');
    expect(options.requestedScopes).toEqual([0, 1]);
    expect(result).toMatchObject({
      identityToken: 'apple:sub-1:robin@privaterelay.appleid.com',
      authorizationCode: 'code-1',
      fullName: { givenName: 'Robin', familyName: 'Hale' },
      email: 'robin@privaterelay.appleid.com',
      user: 'sub-1',
    });
  });

  test('after the first time Apple sends no name, so none goes along', async () => {
    Apple.signInAsync.mockResolvedValueOnce({
      identityToken: 'apple:sub-1:x',
      fullName: { givenName: null, familyName: null },
      email: null,
      user: 'sub-1',
    });
    const result = await signInWithApple();
    expect(result.fullName).toBeNull();
    expect(result.email).toBeNull();
  });

  test('a cancel is quiet, anything else is friendly', async () => {
    const cancel = new Error('canceled');
    cancel.code = 'ERR_REQUEST_CANCELED';
    Apple.signInAsync.mockRejectedValueOnce(cancel);
    expect(isAppleCancel(await signInWithApple().catch((error) => error))).toBe(true);
    Apple.signInAsync.mockRejectedValueOnce(new Error('ERR_INVALID_RESPONSE'));
    const error = await signInWithApple().catch((caught) => caught);
    expect(isAppleCancel(error)).toBe(false);
    expect(error.message).toMatch(/didn't work/);
  });

  test('revoked only when Apple clearly says so, a failed check never signs anyone out', async () => {
    Apple.getCredentialStateAsync.mockResolvedValueOnce(0);
    expect(await isAppleCredentialRevoked('sub-1')).toBe(true);
    Apple.getCredentialStateAsync.mockResolvedValueOnce(1);
    expect(await isAppleCredentialRevoked('sub-1')).toBe(false);
    Apple.getCredentialStateAsync.mockRejectedValueOnce(new Error('offline'));
    expect(await isAppleCredentialRevoked('sub-1')).toBe(false);
    expect(await isAppleCredentialRevoked(null)).toBe(false);
  });

  test('a Hide My Email address reads Hidden by Apple', () => {
    expect(isAppleRelayEmail('abc123@privaterelay.appleid.com')).toBe(true);
    expect(displayEmail('abc123@privaterelay.appleid.com')).toBe('Hidden by Apple');
    expect(displayEmail('robin@example.com')).toBe('robin@example.com');
  });
});
