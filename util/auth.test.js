import {
  login,
  createOwner,
  createTenant,
  refreshSession,
  revokeSession,
  sessionFrom,
  authErrorMessage,
  authSetupMessage,
  isRejectedRefresh,
  AuthError,
} from './auth';
import { seededApi, uninstallFakeApi, test_password } from '../scripts/testing/fakeApi';

// util/auth.js on the fake rent-well-api: the sessions it hands back, the friendly words for every code,
// and the setup message

afterEach(() => uninstallFakeApi());

test('log in gives back both tokens, a number for when the access token runs out, and the user', async () => {
  seededApi();
  const session = await login('taylor@example.com', test_password);
  expect(session.accessToken).toMatch(/^access-/);
  expect(session.refreshToken).toMatch(/^refresh-/);
  expect(typeof session.expiresAt).toBe('number');
  expect(session.expiresAt).toBeGreaterThan(Date.now());
  expect(session.user).toMatchObject({ id: 'owner-taylor', role: 'owner', name: 'Taylor Brooks' });
});

test('a wrong password is the one generic message', async () => {
  seededApi();
  const error = await login('taylor@example.com', 'nope').catch((caught) => caught);
  expect(error).toBeInstanceOf(AuthError);
  expect(error.code).toBe('INVALID_CREDENTIALS');
  expect(error.message).toBe("That email or password isn't right.");
});

test('a short password comes back with its message under the password box', async () => {
  seededApi();
  const error = await createOwner({ name: 'A', email: 'a@example.com', password: 'short' }).catch(
    (caught) => caught,
  );
  expect(error.code).toBe('VALIDATION_ERROR');
  expect(error.field_errors.password).toMatch(/10 characters/);
});

test('a tenant sign up sends the invite code, and a bad code is INVITE_INVALID', async () => {
  const server = seededApi();
  const error = await createTenant({
    invite_code: 'WXYZ2345',
    email: 'c@example.com',
    password: 'long-password-1',
  }).catch((caught) => caught);
  expect(error.code).toBe('INVITE_INVALID');
  expect(server.callsTo('POST', '/auth/register-tenant')[0].body).toEqual({
    inviteCode: 'WXYZ2345',
    email: 'c@example.com',
    password: 'long-password-1',
  });
});

test('refresh tokens are single use: the second try with the same one is turned down', async () => {
  seededApi();
  const first = await login('taylor@example.com', test_password);
  const second = await refreshSession(first.refreshToken);
  expect(second.refreshToken).not.toBe(first.refreshToken);
  const error = await refreshSession(first.refreshToken).catch((caught) => caught);
  expect(error.code).toBe('REFRESH_TOKEN_INVALID');
  expect(isRejectedRefresh(error)).toBe(true);
});

test('log out revokes the refresh token and is quiet with none', async () => {
  const server = seededApi();
  const session = await login('taylor@example.com', test_password);
  await revokeSession(session.refreshToken);
  await revokeSession(null);
  expect(server.callsTo('POST', '/auth/logout')).toHaveLength(1);
  await expect(refreshSession(session.refreshToken)).rejects.toMatchObject({
    code: 'REFRESH_TOKEN_INVALID',
  });
});

test('no network and a timeout get their own words, an unknown code the safe fallback', () => {
  expect(authErrorMessage('NETWORK_ERROR')).toMatch(/Can't reach/);
  expect(authErrorMessage('TIMEOUT')).toMatch(/too long/);
  expect(authErrorMessage('SOMETHING_NEW')).toBe(
    'Something went wrong signing in. Try again in a moment.',
  );
});

test('the setup message shows only when the API address is missing', () => {
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
  expect(authSetupMessage()).toMatch(/EXPO_PUBLIC_API_BASE_URL/);
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://localhost:4000';
  expect(authSetupMessage()).toBe('');
  delete process.env.EXPO_PUBLIC_API_BASE_URL;
});

test('a session from the API keeps a fallback expiry when the date is missing', () => {
  const session = sessionFrom({ user: { id: 'u', role: 'tenant' }, tokens: { accessToken: 'a' } });
  expect(session.user.role).toBe('tenant');
  expect(session.expiresAt).toBeGreaterThan(Date.now());
});
