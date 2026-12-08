// Sign in with Google through @react-native-google-signin/google-signin (Phase 3, real mode only)
// the library's native module isn't in Expo Go, and it throws as soon as it's imported there, so it's only
// required inside a try, and isGoogleAvailable() says false whenever it can't work
// the app only needs the Google ID token, the API checks it and hands back a Rent Well session
import Constants from 'expo-constants';
import { googleSignInEnabled } from '../constants/features';

export const google_cancelled = 'GOOGLE_CANCELLED';

let library = null;
let configured = false;

// the Google client ids from .env
export function googleClientIds() {
  return {
    web: (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim(),
    ios: (process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '').trim(),
  };
}

// the tests hand in a pretend library
export function setGoogleLibrary(fake) {
  library = fake || null;
  configured = false;
}

// loads the Google sign in package only when it's needed, since Expo Go doesn't have it
function loadLibrary() {
  if (library) {
    return library;
  }
  try {
    library = require('@react-native-google-signin/google-signin');
  } catch {
    library = null;
  }
  return library;
}

// true when running in Expo Go
function isExpoGo() {
  return !!Constants && Constants.executionEnvironment === 'storeClient';
}

// false in the demo, in Expo Go, without the native module, or with no client ids in .env or the EAS profile
export function isGoogleAvailable(options) {
  const settings = options || {};
  if (settings.is_demo || isExpoGo()) {
    return false;
  }
  // milestone 3 follow-ups: the flag in constants/features.js decides about the ids (real ones, not the
  // REPLACE_ placeholders, and the iOS id only on an iPhone)
  if (!googleSignInEnabled({ is_demo: settings.is_demo })) {
    return false;
  }
  return !!loadLibrary();
}

// sets up Google sign in the first time it's used
function configureOnce() {
  if (configured) {
    return;
  }
  const ids = googleClientIds();
  loadLibrary().GoogleSignin.configure({ webClientId: ids.web, iosClientId: ids.ios });
  configured = true;
}

// a plain message for Google's error codes
function friendlyError(code) {
  const error = new Error(
    code === 'PLAY_SERVICES_NOT_AVAILABLE'
      ? 'Google sign in needs Google Play services. Use email for now.'
      : "Google sign in didn't work. Try again, or use email.",
  );
  error.code = code || 'GOOGLE_FAILED';
  return error;
}

// gives back { idToken, email, name }, or throws google_cancelled when the person closed the sheet
export async function signInWithGoogle() {
  const google = loadLibrary();
  if (!google) {
    throw friendlyError('GOOGLE_UNAVAILABLE');
  }
  let response;
  try {
    configureOnce();
    if (google.GoogleSignin.hasPlayServices) {
      await google.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }
    response = await google.GoogleSignin.signIn();
  } catch (error) {
    const codes = google.statusCodes || {};
    if (error && (error.code === codes.SIGN_IN_CANCELLED || error.code === 'SIGN_IN_CANCELLED')) {
      const cancelled = new Error('Cancelled');
      cancelled.code = google_cancelled;
      throw cancelled;
    }
    throw friendlyError(
      error && error.code === codes.PLAY_SERVICES_NOT_AVAILABLE
        ? 'PLAY_SERVICES_NOT_AVAILABLE'
        : 'GOOGLE_FAILED',
    );
  }
  if (!response || response.type === 'cancelled') {
    const cancelled = new Error('Cancelled');
    cancelled.code = google_cancelled;
    throw cancelled;
  }
  const data = response.data || {};
  if (!data.idToken) {
    throw friendlyError('GOOGLE_NO_TOKEN');
  }
  const user = data.user || {};
  return { idToken: data.idToken, email: user.email || '', name: user.name || '' };
}

// log out signs out of Google too, so the next Google sign in shows the account picker again
export async function signOutOfGoogle() {
  // milestone 3 follow-ups: with Google off in this build (placeholder ids too) there's nothing to sign out of
  if (!googleSignInEnabled() || isExpoGo()) {
    return;
  }
  const google = loadLibrary();
  if (!google) {
    return;
  }
  try {
    configureOnce();
    await google.GoogleSignin.signOut();
  } catch {
    console.log('Could not sign out of Google');
  }
}

// true when the error just means they closed the Google sheet
export function isGoogleCancel(error) {
  return !!error && error.code === google_cancelled;
}
