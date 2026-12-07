// assignment 12: the token util/http.js puts on every database request (?auth=TOKEN)
// the Express API move: it's the access token util/api.js sends as Authorization: Bearer now
// AuthContext sets it here when someone signs in and clears it on log out, and it hands over its refresh
// function, so util/api.js can get a fresh token without importing AuthContext (no import cycle)
import { createSingleFlight } from './apiHelpers';

// refresh when the token is this close to running out (the API's access tokens last 15 minutes)
export const refresh_margin_ms = 60 * 1000;

// the token only lives in memory here, AuthContext is the one that saves the session to SecureStore
// (util/sessionStorage.js), so nothing in this file ever writes it to disk
let current = { token: null, expires_at: 0 };
let refresher = null;

// step 1: AuthContext calls these when the session changes
export function setAuthToken(token, expires_at) {
  current = { token: token || null, expires_at: Number(expires_at) || 0 };
}

// forgets the token on log out
export function clearAuthToken() {
  current = { token: null, expires_at: 0 };
}

// the token every request sends right now
export function currentAuthToken() {
  return current.token;
}

// refresh is an async function that gets a new token, saves it, calls setAuthToken, and gives back the new
// token, or throws (a rejected refresh token signs the person out inside it before it throws)
export function setTokenRefresher(refresh) {
  refresher = refresh || null;
}

// true when the token is missing or close enough to expiring to refresh it first
export function needsRefresh(expires_at, now) {
  return !expires_at || expires_at - (now === undefined ? Date.now() : now) <= refresh_margin_ms;
}

// two requests that both need a refresh at the same moment share one refresh call
// this matters more than it looks: the API's refresh tokens are single use, so if two requests each sent the
// same refresh token, the second one would be turned down and sign the person out for no reason
const shared_refresh = createSingleFlight(async () => {
  if (!refresher) {
    throw new Error('No refresh available');
  }
  return refresher();
});

// step 2: always refresh, used after the API says 401
export function forceRefresh() {
  return shared_refresh();
}

// step 3: before a request, the token to send: refreshed first if it's about to run out
// if the refresh only failed because of the network, the old token goes out anyway and the next request tries again
export async function freshAuthToken() {
  if (!current.token) {
    return null;
  }
  if (refresher && needsRefresh(current.expires_at)) {
    try {
      return await shared_refresh();
    } catch (error) {
      if (!current.token) {
        // the refresh was turned down and AuthContext already signed out
        throw error;
      }
      return current.token;
    }
  }
  return current.token;
}
