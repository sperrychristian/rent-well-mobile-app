// milestone 3 follow-ups: the one place that says which features this build can really use
// a real signed-in user should never see a button that can't work against the hosted API, so anything that
// needs a setting this deployment doesn't have is switched off here, and the screens read these instead of
// checking on their own. EXPO_PUBLIC_ values get copied into the app when it bundles (eas update included),
// so changing one means publishing again. bank payments aren't here on purpose: the server already answers
// 501 NOT_CONFIGURED when it has no Stripe key, and useStripeAccount hides the card from that answer
import { Platform } from 'react-native';

// true when a setting has a real value: not empty and not one of the REPLACE_ placeholders in eas.json
export function isRealSetting(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text !== '' && !/REPLACE/i.test(text);
}

// true only for the exact word true, so a typo or an empty value leaves a switch off
export function isSwitchOn(value) {
  return typeof value === 'string' && value.trim().toLowerCase() === 'true';
}

// the settings and the platform, read when asked so the tests can change them
// options can hand in { os, env, is_demo } in place of the real ones
function inputs(options) {
  const settings = options || {};
  return {
    os: settings.os || Platform.OS,
    env: settings.env || process.env,
    is_demo: !!settings.is_demo,
  };
}

// Google sign in: the web client id (and the iOS one on an iPhone) have to be real ids, not the
// REPLACE_WITH_GOOGLE_ placeholders, and never in the demo. the server answers 501 until it has its own ids
export function googleSignInEnabled(options) {
  const { os, env, is_demo } = inputs(options);
  if (is_demo || (os !== 'ios' && os !== 'android')) {
    return false;
  }
  if (!isRealSetting(env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID)) {
    return false;
  }
  return os !== 'ios' || isRealSetting(env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID);
}

// Apple sign in: only on an iPhone, and only once EXPO_PUBLIC_APPLE_SIGN_IN=true says the Apple side
// (the Services setup and the server's APPLE_ keys) is done. it's off by default because it isn't yet
export function appleSignInEnabled(options) {
  const { os, env, is_demo } = inputs(options);
  return !is_demo && os === 'ios' && isSwitchOn(env.EXPO_PUBLIC_APPLE_SIGN_IN);
}

// push notifications: off unless EXPO_PUBLIC_PUSH_ENABLED=true, on both phones. I picked a switch over a
// guess because the app can't tell from the inside whether the build has its push credentials: Android
// needs Firebase (FCM) credentials in EAS, which this project doesn't have, so the token call fails, and
// iOS needs the APNs key that comes with the Apple setup, also not done. the demo never sends pushes at all
// (it's local), so it's always off there and the Notifications screen says so in plain words
export function pushNotificationsEnabled(options) {
  const { os, env, is_demo } = inputs(options);
  if (is_demo || (os !== 'ios' && os !== 'android')) {
    return false;
  }
  return isSwitchOn(env.EXPO_PUBLIC_PUSH_ENABLED);
}

// the Add Expense and work order forms draw as a sheet inside the screen instead of in a native Modal
// window, since on Android only the main window reports the keyboard. false puts both back in a Modal
export const use_inline_sheets = true;

// the flags for this build, worked out once when the app loads
export const features = {
  google_sign_in: googleSignInEnabled(),
  apple_sign_in: appleSignInEnabled(),
  push_notifications: pushNotificationsEnabled(),
  use_inline_sheets: use_inline_sheets,
};
