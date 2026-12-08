// profile photos: the plain rules, no React and no network, so they're easy to test
import { demo_landlord } from '../../messages/data/sampleThreads';
import { demo_tenant } from '../../tenants/data/sampleTenants';

// the picker crops a square, so the photo fills the circle without being squashed. the quality here is only
// the picker's own copy, util/uploads.js shrinks it to a 512 pixel JPEG after that anyway
export const profile_picker_options = {
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.8,
};

// the words for each thing that can go wrong, by the error's code (the server's, or util/uploads.js's own)
const avatar_error_messages = {
  AVATAR_TYPE:
    "That photo is in a format Rent Well can't use. Pick a different photo, or take a new one.",
  AVATAR_TOO_SMALL: "That photo couldn't be read. Try picking it again.",
  AVATAR_TOO_LARGE: 'That photo is too big. Pick a smaller one, or take a new one.',
  PAYLOAD_TOO_LARGE: 'That photo is too big. Pick a smaller one, or take a new one.',
  ATTACHMENT_INVALID: "The photo didn't finish uploading. Try again.",
  UPLOAD_FAILED: "The photo didn't upload. Try again.",
  NETWORK_ERROR: "Can't reach the server. Check your connection and try again.",
  TIMEOUT: "Can't reach the server. Check your connection and try again.",
  READ_ONLY: "The server isn't taking changes right now. Try again in a few minutes.",
  MAINTENANCE: "The server isn't taking changes right now. Try again in a few minutes.",
};

// what the profile card says when an upload or a remove fails
export function avatarErrorMessage(error) {
  const code = error && error.code;
  return avatar_error_messages[code] || "Your photo didn't save. Try again.";
}

// the permission note, worded for a profile photo instead of a repair photo
export function profileDeniedMessage(source, can_ask_again) {
  const base =
    source === 'camera'
      ? 'Rent Well needs the camera to take your profile photo. You can still choose one from your library.'
      : 'Rent Well needs your photo library to pick a profile photo. You can still take a new one.';
  return can_ask_again
    ? base
    : base + ' Access was turned off, so turn it on for Rent Well in Settings.';
}

// the demo keeps one photo per side (a file on the phone, nothing goes anywhere). the demo landlord and
// Sam show up all over the demo, so whoever is one of them gets that side's photo
export function demoAvatarFor(demo_avatars, person) {
  if (!demo_avatars || !person) {
    return null;
  }
  if (person.id === demo_landlord.id) {
    return demo_avatars.owner || null;
  }
  if (person.id === demo_tenant.id || person.name === demo_tenant.name) {
    return demo_avatars.tenant || null;
  }
  return null;
}

// a photo url that stopped working (they last 5 minutes) asks for fresh data. several photos can break at
// once, so each kind of reload runs at most once in this window, the rest wait for the next one
export const refresh_window_ms = 30 * 1000;
const last_refresh = new Map();

// runs reload unless the same key ran it in the last 30 seconds, now is only there for the tests
export function refreshOnce(key, reload, now) {
  const time = now === undefined ? Date.now() : now;
  const last = last_refresh.get(key);
  if (typeof reload !== 'function' || (last !== undefined && time - last < refresh_window_ms)) {
    return false;
  }
  last_refresh.set(key, time);
  Promise.resolve()
    .then(reload)
    .catch(() => console.log('Could not refresh after a photo stopped loading'));
  return true;
}

// clears the window, for the tests
export function resetRefreshWindow() {
  last_refresh.clear();
}
