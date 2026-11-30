import { useEffect } from 'react';
import { render, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthProvider, useAuth } from './AuthContext';
import {
  seededApi,
  uninstallFakeApi,
  signInAs,
  test_password,
  test_session_key,
} from '../scripts/testing/fakeApi';
import { sessionUser } from '../util/data/session';
import { api } from '../util/api';
import { currentAuthToken } from '../util/authToken';
import { addLogoutTask, clearLogoutTasks } from '../util/logoutTasks';

// assignment 12: the token in app-wide state, saved on the phone, restored at launch, refreshed when it's
// about to run out, sent on every database request, and forgotten on log out, all against the fake Auth
// the Express API move: the same promises against the fake rent-well-api (scripts/testing/fakeApi.js)

jest.mock('../util/navigationRef', () => ({
  resetTo: jest.fn(),
  navigateWhenReady: jest.fn(),
  navigation_ref: { isReady: () => false },
}));

const peek = {};

function AuthPeek() {
  const auth = useAuth();
  useEffect(() => {
    peek.auth = auth;
  });
  return null;
}

async function settle(rounds) {
  for (let index = 0; index < (rounds || 8); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function renderAuth() {
  const view = render(
    <AuthProvider>
      <AuthPeek />
    </AuthProvider>,
  );
  await settle();
  return view;
}

async function savedSession() {
  const text = await AsyncStorage.getItem(test_session_key);
  return text ? JSON.parse(text) : null;
}

// changes the saved session before the App reads it, like a phone that was closed for a while
async function editSavedSession(changes) {
  const saved = await savedSession();
  await AsyncStorage.setItem(test_session_key, JSON.stringify({ ...saved, ...changes }));
}

let log_spy;

beforeEach(async () => {
  await AsyncStorage.clear();
  Object.keys(peek).forEach((key) => delete peek[key]);
  require('../util/navigationRef').resetTo.mockClear();
  log_spy = jest.spyOn(console, 'log').mockImplementation(() => {});
  clearLogoutTasks();
});

afterEach(() => {
  log_spy.mockRestore();
  uninstallFakeApi();
});

describe('sign up, log in, log out', () => {
  test('a landlord signs up: the token is in state, on the phone, and on every API request', async () => {
    const server = seededApi();
    await renderAuth();
    expect(peek.auth.status).toBe('signed_out');
    await act(async () => {
      await peek.auth.registerOwner({
        name: 'Avery Quinn',
        email: ' Avery.Quinn@Example.com ',
        password: 'long-password-1',
      });
    });
    expect(peek.auth.isAuthenticated).toBe(true);
    expect(peek.auth.user).toMatchObject({ role: 'owner', name: 'Avery Quinn' });
    expect(server.callsTo('POST', '/auth/register-owner')[0].body.email).toBe(
      'Avery.Quinn@Example.com',
    );
    const saved = await savedSession();
    expect(saved.accessToken).toBe(peek.auth.token);
    expect(saved.refreshToken).toBeTruthy();
    expect(sessionUser().id).toBe(peek.auth.user.id);
    await act(async () => {
      await api.get('/properties');
    });
    const last = server.fetch.calls[server.fetch.calls.length - 1];
    expect(last.headers.Authorization).toBe('Bearer ' + peek.auth.token);
  });

  test('log in, then log out revokes the refresh token and clears storage and memory', async () => {
    const server = seededApi();
    await renderAuth();
    await act(async () => {
      await peek.auth.login('taylor@example.com', test_password);
    });
    expect(peek.auth.user).toMatchObject({ id: 'owner-taylor', role: 'owner' });
    const refresh_token = (await savedSession()).refreshToken;
    await act(async () => {
      await peek.auth.logout();
    });
    expect(server.callsTo('POST', '/auth/logout')[0].body).toEqual({
      refreshToken: refresh_token,
    });
    expect(peek.auth.status).toBe('signed_out');
    expect(peek.auth.opens_on_login).toBe(true);
    expect(await savedSession()).toBeNull();
    expect(currentAuthToken()).toBeNull();
    expect(sessionUser()).toBeNull();
  });

  test('log out still signs out when the server cannot be reached, and runs the logout tasks first', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    await renderAuth();
    const order = [];
    addLogoutTask('push', () => {
      order.push('push:' + (currentAuthToken() ? 'token' : 'none'));
    });
    server.fetch.failNext(/\/auth\/logout/, 0);
    await act(async () => {
      await peek.auth.logout();
    });
    expect(order).toEqual(['push:token']);
    expect(peek.auth.status).toBe('signed_out');
    expect(await savedSession()).toBeNull();
  });

  test('a wrong password says so and nothing is saved', async () => {
    seededApi();
    await renderAuth();
    let caught = null;
    await act(async () => {
      caught = await peek.auth
        .login('taylor@example.com', 'wrong-password')
        .catch((error) => error);
    });
    expect(caught.code).toBe('INVALID_CREDENTIALS');
    expect(caught.message).toBe("That email or password isn't right.");
    expect(peek.auth.status).toBe('signed_out');
    expect(await savedSession()).toBeNull();
  });

  test('signing up with an email that has an account is "email taken"', async () => {
    seededApi();
    await renderAuth();
    let caught = null;
    await act(async () => {
      caught = await peek.auth
        .registerOwner({ name: 'Taylor', email: 'taylor@example.com', password: 'long-password-1' })
        .catch((error) => error);
    });
    expect(caught.code).toBe('EMAIL_TAKEN');
    expect(peek.auth.status).toBe('signed_out');
  });

  test('a tenant signs up with an invite code and gets their rental', async () => {
    const server = seededApi();
    const invite = server.state.bundles['owner-taylor'].invites.find(
      (item) => item.status === 'pending' && item.expiresAt > new Date().toISOString(),
    );
    await renderAuth();
    await act(async () => {
      await peek.auth.registerTenant({
        invite_code: invite.code.slice(0, 4) + '-' + invite.code.slice(4).toLowerCase(),
        name: 'Casey Fox',
        email: 'casey@example.com',
        password: 'long-password-1',
      });
    });
    expect(peek.auth.user).toMatchObject({ role: 'tenant', name: 'Casey Fox' });
    const me = await api.get('/me');
    expect(me.user.activeTenancies).toHaveLength(1);
  });
});

describe('auto-login at launch', () => {
  test('a saved, still good token opens signed in with no refresh', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    await renderAuth();
    expect(peek.auth.status).toBe('signed_in');
    expect(peek.auth.user.id).toBe('owner-taylor');
    expect(server.counts.refresh).toBe(0);
  });

  test('an expired token refreshes quietly and the new tokens are saved (refresh tokens are single use)', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    const old = await savedSession();
    await editSavedSession({ expiresAt: Date.now() - 1000 });
    server.expireAccessTokens();
    await renderAuth();
    expect(server.counts.refresh).toBe(1);
    const saved = await savedSession();
    expect(saved.refreshToken).not.toBe(old.refreshToken);
    expect(saved.accessToken).not.toBe(old.accessToken);
    expect(peek.auth.status).toBe('signed_in');
  });

  test('a token within a minute of running out refreshes too', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    await editSavedSession({ expiresAt: Date.now() + 30 * 1000 });
    await renderAuth();
    expect(server.counts.refresh).toBe(1);
  });

  test('a rejected refresh signs out with the session ended note and goes to Login', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    await editSavedSession({ expiresAt: Date.now() - 1000 });
    server.revokeRefreshTokens();
    await renderAuth();
    expect(peek.auth.status).toBe('signed_out');
    expect(peek.auth.session_expired).toBe(true);
    expect(require('../util/navigationRef').resetTo).toHaveBeenCalledWith('Login');
    expect(await savedSession()).toBeNull();
  });

  test('offline, an expired token still opens signed in from the saved copy', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    await editSavedSession({ expiresAt: Date.now() - 1000 });
    server.fetch.offline = true;
    await renderAuth();
    expect(peek.auth.status).toBe('signed_in');
    expect(peek.auth.user.id).toBe('owner-taylor');
    expect(await savedSession()).not.toBeNull();
  });

  test('an account that is gone on the server signs out at launch', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    server.state.users['owner-taylor'].deleted = true;
    await renderAuth();
    expect(peek.auth.status).toBe('signed_out');
    expect(require('../util/navigationRef').resetTo).toHaveBeenCalledWith('Login');
  });

  test('an old Firebase session on the phone is ignored, so it opens signed out', async () => {
    seededApi();
    await AsyncStorage.setItem(
      test_session_key,
      JSON.stringify({ idToken: 'x', refreshToken: 'y', localId: 'z', user: { id: 'z' } }),
    );
    await renderAuth();
    expect(peek.auth.status).toBe('signed_out');
  });

  test('nothing saved opens signed out', async () => {
    seededApi();
    await renderAuth();
    expect(peek.auth.status).toBe('signed_out');
    expect(peek.auth.session_expired).toBe(false);
  });
});

describe('the token on API requests', () => {
  test('two quick requests that both get a 401 share one refresh call', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    await renderAuth();
    server.expireAccessTokens();
    await act(async () => {
      await Promise.all([api.get('/properties'), api.get('/invites')]);
    });
    expect(server.counts.refresh).toBe(1);
  });

  test('a 401 is retried exactly once after a refresh', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    await renderAuth();
    server.expireAccessTokens();
    const before = server.callsTo('GET', '/properties').length;
    let result = null;
    await act(async () => {
      result = await api.get('/properties');
    });
    expect(result.properties.length).toBeGreaterThan(0);
    expect(server.callsTo('GET', '/properties').length - before).toBe(2);
  });

  test('a 401 after a rejected refresh signs out', async () => {
    const server = seededApi();
    await signInAs(server, 'owner-taylor');
    await renderAuth();
    server.expireAccessTokens();
    server.revokeRefreshTokens();
    let caught = null;
    await act(async () => {
      caught = await api.get('/properties').catch((error) => error);
    });
    expect(caught.code).toBe('REFRESH_TOKEN_INVALID');
    expect(peek.auth.status).toBe('signed_out');
    expect(peek.auth.session_expired).toBe(true);
  });

  test('tokens never show up in logs or error text', async () => {
    const server = seededApi();
    const { session } = await signInAs(server, 'owner-taylor');
    await renderAuth();
    server.expireAccessTokens();
    server.revokeRefreshTokens();
    let caught = null;
    await act(async () => {
      caught = await api.get('/properties').catch((error) => error);
    });
    const logged = JSON.stringify(log_spy.mock.calls);
    [session.accessToken, session.refreshToken].forEach((token) => {
      expect(logged).not.toContain(token);
      expect(caught.message).not.toContain(token);
    });
  });
});
