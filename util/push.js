// Phase 5: push notifications on this phone (expo-notifications), real accounts only
// asks for permission only after the in-app explanation (never on Login), gets the Expo push token with the
// EAS project id, and registers it with rent-well-api with the phone's time zone (quiet hours are 9pm to 8am)
// push needs a real phone, a dev or store build (not Expo Go), and the EAS project id, anywhere else every
// function here quietly does nothing, and a "no" on the permission never breaks anything
import { Platform, Linking } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { whileSystemDialog } from './appLock';
import { registerPushToken, unregisterPushToken } from './data/push';
import { pushNotificationsEnabled } from '../constants/features';

// the token this phone registered, so log out removes the same one
let registered_token = null;
let handler_ready = false;

// the EAS project id from app.config.js (extra.eas.projectId), or the one EAS puts in a build
export function easProjectId() {
  const extra = Constants && Constants.expoConfig ? Constants.expoConfig.extra : null;
  const from_extra = extra && extra.eas ? extra.eas.projectId : null;
  const from_build = Constants && Constants.easConfig ? Constants.easConfig.projectId : null;
  const id = from_extra || from_build || null;
  // the placeholder in app.config.js isn't a real project yet
  return id && !String(id).startsWith('REPLACE_') ? id : null;
}

// why push can't work here, or null when it can
export function pushUnavailableReason(options) {
  const settings = options || {};
  if (settings.is_demo) {
    return 'demo';
  }
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') {
    return 'platform';
  }
  if (!Device.isDevice) {
    return 'simulator';
  }
  if (Constants && Constants.executionEnvironment === 'storeClient') {
    return 'expo_go';
  }
  if (!easProjectId()) {
    return 'no_project';
  }
  // milestone 3 follow-ups: this build has no push credentials (see constants/features.js), so with
  // EXPO_PUBLIC_PUSH_ENABLED off nothing asks, registers, or shows a push error
  if (!pushNotificationsEnabled()) {
    return 'disabled';
  }
  return null;
}

// true when this phone can get push notifications
export function isPushSupported(options) {
  return pushUnavailableReason(options) === null;
}

// the phone's IANA time zone (America/Chicago), or null when it can't say
export function phoneTimeZone() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof zone === 'string' && zone.includes('/') ? zone : null;
  } catch {
    return null;
  }
}

// 'granted', 'denied', 'undetermined', or 'unavailable' when push can't work here
export async function permissionState(options) {
  if (!isPushSupported(options)) {
    return 'unavailable';
  }
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted || current.status === 'granted') {
      return 'granted';
    }
    // iOS provisional counts as allowed, it delivers quietly
    if (current.ios && current.ios.status === Notifications.IosAuthorizationStatus.PROVISIONAL) {
      return 'granted';
    }
    return current.canAskAgain === false || current.status === 'denied' ? 'denied' : 'undetermined';
  } catch {
    return 'unavailable';
  }
}

// the system prompt, only ever after the in-app explanation, true when it was allowed
export async function askPermission() {
  try {
    const asked = await whileSystemDialog(() => Notifications.requestPermissionsAsync());
    return !!asked && (asked.granted || asked.status === 'granted');
  } catch {
    return false;
  }
}

// shows a banner even while the app is open, the server already skips pushes for the thread on screen
export function setupNotificationHandler() {
  if (handler_ready) {
    return;
  }
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    handler_ready = true;
  } catch {
    console.log('Notifications are not available here');
  }
}

// gets the Expo push token and sends it to the API, only when the permission is already allowed
// gives back the token, or null when anything along the way didn't work
export async function registerThisPhone(options) {
  if ((await permissionState(options)) !== 'granted') {
    return null;
  }
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Rent Well',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const result = await Notifications.getExpoPushTokenAsync({ projectId: easProjectId() });
    const token = result && result.data ? result.data : null;
    if (!token) {
      return null;
    }
    await registerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android', phoneTimeZone());
    registered_token = token;
    return token;
  } catch {
    console.log('Push notifications are not set up on this phone');
    return null;
  }
}

// a log out task: runs while the session still works, so the phone stops getting pushes for the account
export async function unregisterThisPhone() {
  const token = registered_token;
  registered_token = null;
  try {
    await Notifications.setBadgeCountAsync(0);
  } catch {
    // no badge to clear here
  }
  if (!token) {
    return;
  }
  try {
    await unregisterPushToken(token);
  } catch {
    console.log('Could not remove the push token');
  }
}

// the push token this phone registered, or null
export function registeredToken() {
  return registered_token;
}

// the token can change (a restore, a reinstall of the OS push service), so it registers again when it does
export function listenForTokenChanges(onChange) {
  try {
    const subscription = Notifications.addPushTokenListener(() => onChange());
    return () => subscription.remove();
  } catch {
    return () => {};
  }
}

// the push's data, from a received notification or a tapped one
export function pushDataOf(notification_or_response) {
  const notification =
    notification_or_response && notification_or_response.notification
      ? notification_or_response.notification
      : notification_or_response;
  const content =
    notification && notification.request && notification.request.content
      ? notification.request.content
      : null;
  return content && content.data ? content.data : null;
}

// the id of a push, from the notification or the tap on it
export function pushIdOf(notification_or_response) {
  const notification =
    notification_or_response && notification_or_response.notification
      ? notification_or_response.notification
      : notification_or_response;
  return notification && notification.request ? notification.request.identifier : null;
}

// onReceived(data) while the app is open, onTap(response) for taps (and once for the tap that launched it)
export function listenForPushes(onReceived, onTap) {
  const subscriptions = [];
  try {
    subscriptions.push(
      Notifications.addNotificationReceivedListener((notification) =>
        onReceived(pushDataOf(notification)),
      ),
    );
    subscriptions.push(Notifications.addNotificationResponseReceivedListener(onTap));
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          onTap(response);
          Notifications.clearLastNotificationResponseAsync().catch(() => {});
        }
      })
      .catch(() => console.log('Could not read the last notification'));
  } catch {
    console.log('Notification taps are not available here');
  }
  return () => subscriptions.forEach((subscription) => subscription.remove());
}

// the app icon's number: unread messages (the API's unreadCount per conversation, added up)
export async function setBadge(count) {
  try {
    await Notifications.setBadgeCountAsync(Math.max(0, count || 0));
  } catch {
    // no badge here
  }
}

// iOS Settings for Rent Well, where a "Don't Allow" gets turned back on
export function openSystemSettings() {
  return Linking.openSettings().catch(() => null);
}

// for the tests
export function resetPushState() {
  registered_token = null;
  handler_ready = false;
}
