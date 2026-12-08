// Sign in with Apple through expo-apple-authentication (Phase 3, real mode on iOS only)
// a random nonce goes to Apple as its SHA256, and the raw nonce goes to the API, which checks Apple's token
// was made for this exact sign in. Apple only sends the name and email the first time someone authorizes
// the app, so they go to the API in that same request or they're gone
import { Platform } from 'react-native';
import { appleSignInEnabled } from '../constants/features';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';

export const apple_cancelled = 'APPLE_CANCELLED';
// the Apple user id is kept on the phone so the launch check can ask Apple whether it's still allowed
export const apple_user_key = 'rent_well_apple_user';

// a random nonce, 32 bytes as hex, made fresh for every sign in
export function makeRawNonce() {
  const bytes = Crypto.getRandomBytes(32);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

// the SHA-256 of the nonce, which is what Apple puts in its token
export async function hashNonce(raw_nonce) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, raw_nonce, {
    encoding: Crypto.CryptoEncoding.HEX,
  });
}

// true only on iOS, outside the demo, when the phone supports Sign in with Apple
export async function isAppleAvailable(options) {
  const settings = options || {};
  if (settings.is_demo || Platform.OS !== 'ios') {
    return false;
  }
  // milestone 3 follow-ups: off until EXPO_PUBLIC_APPLE_SIGN_IN=true says the Apple setup is done
  if (!appleSignInEnabled()) {
    return false;
  }
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

// the error for when they close the Apple sheet
function cancelledError() {
  const error = new Error('Cancelled');
  error.code = apple_cancelled;
  return error;
}

// gives back { identityToken, authorizationCode, rawNonce, fullName, email, user }
// fullName is { givenName, familyName } or null, email is null after the first time
export async function signInWithApple() {
  const raw_nonce = makeRawNonce();
  const hashed = await hashNonce(raw_nonce);
  let credential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashed,
    });
  } catch (error) {
    if (error && error.code === 'ERR_REQUEST_CANCELED') {
      throw cancelledError();
    }
    const friendly = new Error("Sign in with Apple didn't work. Try again, or use email.");
    friendly.code = 'APPLE_FAILED';
    throw friendly;
  }
  if (!credential || !credential.identityToken) {
    const friendly = new Error("Sign in with Apple didn't work. Try again, or use email.");
    friendly.code = 'APPLE_NO_TOKEN';
    throw friendly;
  }
  const name = credential.fullName || {};
  const has_name = !!(name.givenName || name.familyName);
  return {
    identityToken: credential.identityToken,
    authorizationCode: credential.authorizationCode || null,
    rawNonce: raw_nonce,
    fullName: has_name
      ? { givenName: name.givenName || null, familyName: name.familyName || null }
      : null,
    email: credential.email || null,
    user: credential.user || null,
  };
}

// true when Apple says this Apple id took back its permission (Settings, Sign in with Apple, Stop Using)
// anything else, including no network, is false so a launch never signs anyone out by mistake
export async function isAppleCredentialRevoked(apple_user) {
  if (!apple_user || Platform.OS !== 'ios') {
    return false;
  }
  try {
    const state = await AppleAuthentication.getCredentialStateAsync(apple_user);
    return state === AppleAuthentication.AppleAuthenticationCredentialState.REVOKED;
  } catch {
    return false;
  }
}

// true when the error just means they closed the Apple sheet
export function isAppleCancel(error) {
  return !!error && error.code === apple_cancelled;
}

// Apple's Hide My Email addresses end in privaterelay.appleid.com, the app labels them "Hidden by Apple"
export function isAppleRelayEmail(email) {
  return typeof email === 'string' && /@privaterelay\.appleid\.com$/i.test(email.trim());
}

// shows "Hidden by Apple" in place of a private relay address
export function displayEmail(email) {
  return isAppleRelayEmail(email) ? 'Hidden by Apple' : email || '';
}
