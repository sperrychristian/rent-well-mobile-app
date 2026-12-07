// push tokens and notification preferences on rent-well-api (API.md, Push tokens, Mobile app contract)
import { api } from '../api';

// the five categories the server keeps, in the order the Notifications screen lists them
export const preference_keys = ['messages', 'workOrders', 'payments', 'rentReminders', 'lease'];

// the server's answer with every key there, anything missing counts as on (the server's default)
export function fromApiPreferences(data) {
  const value = data || {};
  const all = {};
  preference_keys.forEach((key) => {
    all[key] = value[key] !== false;
  });
  return all;
}

// time_zone is the phone's IANA zone (America/Chicago), the server uses it for quiet hours
// it's left out when the phone can't say, the server falls back to the property's zone
export async function registerPushToken(token, platform, time_zone) {
  const body = { token: token, platform: platform };
  if (time_zone) {
    body.timeZone = time_zone;
  }
  const data = await api.post('/push-tokens', body);
  return data && data.pushToken ? data.pushToken : null;
}

// 204 even for a token the server never had
export function unregisterPushToken(token) {
  return api.delete('/push-tokens', { body: { token: token } });
}

// which push notifications this account wants
export async function getNotificationPreferences() {
  return fromApiPreferences(await api.get('/me/notification-preferences'));
}

// partial: only what changed goes up, all five come back
export async function updateNotificationPreferences(changes) {
  return fromApiPreferences(await api.put('/me/notification-preferences', changes));
}

// { devices } is how many phones it went to, 0 when none are registered
export async function sendTestPush() {
  const data = await api.post('/me/push/test');
  return { devices: data && typeof data.devices === 'number' ? data.devices : 0 };
}
