// the API address comes from .env (git ignored) or the EAS profile, never from the code
// Expo copies EXPO_PUBLIC_ values into the app when it bundles, so after changing .env run npx expo start -c
// .env.example shows what goes in .env

// the Express API (rent-well-api), like https://api.example.com, or http://192.168.1.20:4000 on my wifi
// it's read inside a function so the tests can set it, and a trailing slash gets trimmed in case one sneaks in
export function apiBaseUrl() {
  const value = process.env.EXPO_PUBLIC_API_BASE_URL || '';
  return value.trim().replace(/\/+$/, '');
}

// true once there's an address, the auth screens show a setup message until then
export function isApiConfigured() {
  return apiBaseUrl() !== '';
}

// a release build has to talk to the API over https, a dev build can use plain http on my own wifi
// gives back what's wrong in plain words, or null when the address is fine
export function apiConfigProblem(url, is_dev) {
  if (is_dev) {
    return null;
  }
  if (!url) {
    return 'EXPO_PUBLIC_API_BASE_URL is missing. Set it in the EAS profile (eas.json) and build again.';
  }
  if (!/^https:\/\//i.test(url)) {
    return 'EXPO_PUBLIC_API_BASE_URL has to start with https:// in a release build. It is ' + url;
  }
  return null;
}

// App.js calls this once at startup, a release build with a bad address stops right there with the reason
export function assertApiConfig(is_dev) {
  const problem = apiConfigProblem(apiBaseUrl(), is_dev);
  if (problem) {
    throw new Error(problem);
  }
}

// the old Firebase settings (EXPO_PUBLIC_FIREBASE_DB_URL and EXPO_PUBLIC_FIREBASE_API_KEY) only matter on the
// milestone-2-firebase and assignment-12-auth branches now, nothing on master reads them

// ----- legacy, removed with util/http.js later in the Express API move -----

export function firebaseDbUrl() {
  const value = process.env.EXPO_PUBLIC_FIREBASE_DB_URL || '';
  return value.trim().replace(/\/+$/, '');
}

export function firebaseApiKey() {
  return (process.env.EXPO_PUBLIC_FIREBASE_API_KEY || '').trim();
}

function trimmedBase(value, fallback) {
  const picked = (value || '').trim() || fallback;
  return picked.replace(/\/+$/, '');
}

export function firebaseAuthUrl() {
  return trimmedBase(
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_URL,
    'https://identitytoolkit.googleapis.com',
  );
}

export function firebaseTokenUrl() {
  return trimmedBase(
    process.env.EXPO_PUBLIC_FIREBASE_TOKEN_URL,
    'https://securetoken.googleapis.com',
  );
}
