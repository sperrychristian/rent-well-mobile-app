// a password log in for an account that only signs in with Google or Apple gets the same generic 401
// INVALID_CREDENTIALS as a wrong password (API.md), so it shows the normal wrong email or password words
// assignment 12: sign up and log in with Firebase Authentication through its REST API, with plain fetch
// this follows the lecture's util/auth.js: one authenticate(mode, email, password) and two small exports
// that call it, createUser and login.
// the Express API move: the same idea on rent-well-api's /auth routes now (API.md, Auth). authenticate(mode, body)
// posts to /auth/<mode> and hands back the session the app keeps, every failure is an AuthError with friendly words
// screens never call fetch for this, they go through AuthContext, which calls these
import { api } from './api';
import { ApiError } from './apiHelpers';
import { apiBaseUrl } from '../constants/config';

// the friendly words for every auth code, the raw codes never reach the screen
// a wrong email and a wrong password share one message on purpose, so nobody can tell which half was wrong
const wrong_login = "That email or password isn't right.";
const session_ended = 'Your session ended. Please log in again.';
const auth_messages = {
  EMAIL_EXISTS: 'An account with that email already exists. Log in instead.',
  EMAIL_TAKEN: 'An account with that email already exists. Log in instead.',
  INVALID_CREDENTIALS: wrong_login,
  INVITE_INVALID:
    "That invite code doesn't work. It may be used or expired, ask your landlord for a new one.",
  VALIDATION_ERROR: 'Check the form and try again.',
  RATE_LIMITED: 'Too many tries. Wait a few minutes and try again.',
  NOT_CONFIGURED:
    'The server address is missing. Add EXPO_PUBLIC_API_BASE_URL to .env, then restart Expo with npx expo start -c.',
  NETWORK_ERROR: "Can't reach the sign in server. Check your connection and try again.",
  TIMEOUT: 'Signing in took too long. Check your connection and try again.',
  MAINTENANCE: 'Rent Well is down for a short update. Try again in a few minutes.',
  // the refresh token answers
  REFRESH_TOKEN_INVALID: session_ended,
  TOKEN_INVALID: session_ended,
  UNAUTHORIZED: session_ended,
  TOKEN_EXPIRED: session_ended,
  // social sign in (Phase 3)
  ACCOUNT_EXISTS:
    'You already have a Rent Well account with that email. Log in with your password, then link this sign in from Settings.',
  INVALID_ID_TOKEN: "That sign in couldn't be checked. Try again.",
  SIGNUP_TOKEN_INVALID: 'That sign up took too long and expired. Start again from Log In.',
  EMAIL_REQUIRED:
    "That sign in didn't share an email, so there's nothing to make the account with. Try another way to sign in.",
  SOCIAL_NOT_CONFIGURED: "That sign in option isn't set up on the server yet. Use email for now.",
  UNKNOWN: 'Something went wrong signing in. Try again in a moment.',
};

// the refresh codes that mean the saved session is dead for good (log in again), anything else might pass
const rejected_refresh_codes = ['REFRESH_TOKEN_INVALID', 'TOKEN_EXPIRED', 'UNAUTHORIZED'];

// every screen reads its message from here, an unknown code gets the safe fallback
export function authErrorMessage(code) {
  return auth_messages[code] || auth_messages.UNKNOWN;
}

// the one setup message the signed-out screens show when .env is missing the address, '' when it's there
// (the demo doesn't need it)
export function authSetupMessage() {
  if (!apiBaseUrl()) {
    return auth_messages.NOT_CONFIGURED;
  }
  return '';
}

// one error type for every way auth can fail: code is the API's, message is always the friendly one
// field_errors comes from a VALIDATION_ERROR, so a form can put each message under its own box
export class AuthError extends Error {
  constructor(code, status, field_errors) {
    const known = auth_messages[code] ? code : 'UNKNOWN';
    super(authErrorMessage(known));
    this.name = 'AuthError';
    this.code = known;
    this.status = status || 0;
    this.field_errors = field_errors || {};
  }
}

// true when the refresh token itself was turned down, so the app has to sign out
export function isRejectedRefresh(error) {
  return !!error && rejected_refresh_codes.includes(error.code);
}

// true when the phone just couldn't reach the server, so the saved session is kept and tried again later
export function isNetworkFailure(error) {
  return !!error && (error.code === 'NETWORK_ERROR' || error.code === 'TIMEOUT');
}

// an ApiError from util/api.js becomes an AuthError, the server's validation messages stay with their fields
export function toAuthError(error) {
  if (error instanceof AuthError) {
    return error;
  }
  if (error instanceof ApiError) {
    const code =
      error.code === 'NOT_CONFIGURED' && error.status === 501
        ? 'SOCIAL_NOT_CONFIGURED'
        : error.code;
    const auth_error = new AuthError(code, error.status, error.field_errors);
    if (code === 'VALIDATION_ERROR' && error.message) {
      auth_error.message = error.message;
    }
    return auth_error;
  }
  return new AuthError('UNKNOWN', 0);
}

// the user the app keeps: the API's User, with the tenant's rentals when /me sends them
export function sessionUserFrom(api_user) {
  const user = api_user || {};
  return {
    id: user.id,
    role: user.role === 'tenant' ? 'tenant' : 'owner',
    name: user.name || '',
    email: user.email || '',
    createdAt: user.createdAt || null,
    // profile photos: a signed url that runs out after 5 minutes, or null. it's never saved on the phone
    // (util/sessionStorage.js leaves it out), the next GET /me or refresh brings a fresh one
    avatarUrl: user.avatarUrl || null,
  };
}

// the API's Session ({ user, tokens }) in the shape the phone saves
// expiresAt is a number (ms) so the refresh check is plain math
export function sessionFrom(data) {
  const tokens = (data && data.tokens) || {};
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    expiresAt: Date.parse(tokens.accessTokenExpiresAt) || Date.now() + 15 * 60 * 1000,
    refreshExpiresAt: Date.parse(tokens.refreshTokenExpiresAt) || null,
    user: sessionUserFrom(data && data.user),
  };
}

// step 1: mode is the route under /auth ("login", "register-owner", "register-tenant", "google", ...)
export async function authenticate(mode, body) {
  try {
    const data = await api.post('/auth/' + mode, body, { auth: false, retry: false });
    return data;
  } catch (error) {
    throw toAuthError(error);
  }
}

// step 2: the small helpers AuthContext uses, each hands back a session
export async function login(email, password) {
  return sessionFrom(await authenticate('login', { email: email, password: password }));
}

// fields: name, email, password
export async function createOwner(fields) {
  return sessionFrom(
    await authenticate('register-owner', {
      email: fields.email,
      password: fields.password,
      name: fields.name,
    }),
  );
}

// fields: invite_code, name, email, password. name is optional, the server uses the invite's name without it
export async function createTenant(fields) {
  const body = { inviteCode: fields.invite_code, email: fields.email, password: fields.password };
  if (fields.name) {
    body.name = fields.name;
  }
  return sessionFrom(await authenticate('register-tenant', body));
}

// step 3: refresh tokens are single use, so the new one comes back and has to be saved before anything else
export async function refreshSession(refresh_token) {
  return sessionFrom(await authenticate('refresh', { refreshToken: refresh_token }));
}

// step 4: log out revokes the refresh token on the server, the server answers 204 even for one it doesn't know
export async function revokeSession(refresh_token) {
  if (!refresh_token) {
    return;
  }
  await api.post('/auth/logout', { refreshToken: refresh_token }, { auth: false, retry: false });
}

// the signed-in user, fresh from the server (a tenant's comes with their active and ended rentals)
export async function getMe() {
  const data = await api.get('/me');
  return data.user;
}

// ----- Phase 3: Sign in with Google and Apple -----

// the API answers a social sign in with a whole session (an existing account), or
// { status: 'needs_profile', provider, signupToken, email, name } when this person has no Rent Well account yet
// gives back { session } or { needs_profile: { provider, signup_token, email, name } }
function socialResult(data) {
  if (data && data.status === 'needs_profile') {
    return {
      needs_profile: {
        provider: data.provider,
        signup_token: data.signupToken,
        email: data.email || '',
        name: data.name || '',
      },
    };
  }
  return { session: sessionFrom(data) };
}

// trades a Google id token for a Rent Well session
export async function googleSignIn(id_token) {
  return socialResult(await authenticate('google', { idToken: id_token }));
}

// credential is what util/appleAuth.js gives back, the name and email only come the first time
export async function appleSignIn(credential) {
  const body = { identityToken: credential.identityToken, rawNonce: credential.rawNonce };
  if (credential.authorizationCode) {
    body.authorizationCode = credential.authorizationCode;
  }
  if (credential.fullName) {
    body.fullName = credential.fullName;
  }
  if (credential.email) {
    body.email = credential.email;
  }
  return socialResult(await authenticate('apple', body));
}

// Finish setup: fields are { signup_token, role, name, invite_code }, the token only ever lives in memory
export async function completeSocialSignUp(fields) {
  const body = { signupToken: fields.signup_token, role: fields.role };
  if (fields.name) {
    body.name = fields.name;
  }
  if (fields.role === 'tenant' && fields.invite_code) {
    body.inviteCode = fields.invite_code;
  }
  return sessionFrom(await authenticate('social/complete', body));
}
