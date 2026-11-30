import { apiRequest, api, api_settings, onApiEvent, apiUrl } from './api';
import { setAuthToken, clearAuthToken, setTokenRefresher, currentAuthToken } from './authToken';
import { ApiError } from './apiHelpers';
import {
  apiBaseUrl,
  apiConfigProblem,
  assertApiConfig,
  isApiConfigured,
} from '../constants/config';

// util/api.js against a pretend fetch: the header, the errors, the retries, and the one shared refresh

const base = 'https://api.rent-well.test';
const saved_fetch = global.fetch;
const saved_url = process.env.EXPO_PUBLIC_API_BASE_URL;
const saved_delays = api_settings.retry_delays_ms;

function answer(status, body, headers) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status: status,
    headers: { get: (name) => (headers || {})[name.toLowerCase()] || null },
    text: async () => text,
  };
}

// a fetch that answers from a list in order and remembers every call
function scriptedFetch(answers) {
  const calls = [];
  const fn = jest.fn(async (url, init) => {
    calls.push({ url, init });
    const next = answers.length > 1 ? answers.shift() : answers[0];
    if (next instanceof Error) {
      throw next;
    }
    return typeof next === 'function' ? next(url, init) : next;
  });
  fn.calls = calls;
  return fn;
}

beforeEach(() => {
  process.env.EXPO_PUBLIC_API_BASE_URL = base + '/';
  api_settings.retry_delays_ms = [1, 1];
  clearAuthToken();
  setTokenRefresher(null);
});

afterAll(() => {
  global.fetch = saved_fetch;
  api_settings.retry_delays_ms = saved_delays;
  if (saved_url === undefined) {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
  } else {
    process.env.EXPO_PUBLIC_API_BASE_URL = saved_url;
  }
});

describe('config', () => {
  test('the base url is trimmed and read every time', () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = '  http://192.168.1.20:4000//  ';
    expect(apiBaseUrl()).toBe('http://192.168.1.20:4000');
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    expect(isApiConfigured()).toBe(false);
  });

  test('a release build needs https, a dev build can use http', () => {
    expect(apiConfigProblem('http://192.168.1.20:4000', true)).toBeNull();
    expect(apiConfigProblem('https://api.example.com', false)).toBeNull();
    expect(apiConfigProblem('http://api.example.com', false)).toMatch(/https/);
    expect(apiConfigProblem('', false)).toMatch(/missing/);
    process.env.EXPO_PUBLIC_API_BASE_URL = 'http://api.example.com';
    expect(() => assertApiConfig(false)).toThrow(/https/);
    expect(() => assertApiConfig(true)).not.toThrow();
  });

  test('no address is a NOT_CONFIGURED error and nothing is sent', async () => {
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    global.fetch = scriptedFetch([answer(200, {})]);
    await expect(api.get('/properties')).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test('the query skips empty values', () => {
    expect(apiUrl('/work-orders', { status: 'Open', cursor: null, q: '' })).toBe(
      base + '/work-orders?status=Open',
    );
  });
});

describe('requests', () => {
  test('a signed-in request sends the bearer token and JSON', async () => {
    setAuthToken('access-1', Date.now() + 10 * 60 * 1000);
    global.fetch = scriptedFetch([answer(201, { property: { id: 'p1' } })]);
    const data = await api.post('/properties', { name: 'Maple' });
    expect(data).toEqual({ property: { id: 'p1' } });
    const { url, init } = global.fetch.calls[0];
    expect(url).toBe(base + '/properties');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Bearer access-1');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ name: 'Maple' });
  });

  test('a signed-out route never sends a token', async () => {
    setAuthToken('access-1', Date.now() + 10 * 60 * 1000);
    global.fetch = scriptedFetch([answer(200, { ok: true })]);
    await api.post('/auth/login', { email: 'a@b.co', password: 'x' }, { auth: false });
    expect(global.fetch.calls[0].init.headers.Authorization).toBeUndefined();
  });

  test('204 gives back null', async () => {
    global.fetch = scriptedFetch([answer(204)]);
    expect(await api.delete('/properties/p1')).toBeNull();
  });

  test('a validation error keeps one message per field and the request id', async () => {
    global.fetch = scriptedFetch([
      answer(
        400,
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Request is invalid',
            details: [{ location: 'body', path: 'name', message: 'Name is required' }],
          },
        },
        { 'x-request-id': 'req-123' },
      ),
    ]);
    const error = await api.post('/properties', {}).catch((caught) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.field_errors).toEqual({ name: 'Name is required' });
    expect(error.request_id).toBe('req-123');
  });

  test('a known code gets the friendly words, a 503 with no body is maintenance', async () => {
    const heard = [];
    const stop = onApiEvent((name) => heard.push(name));
    global.fetch = scriptedFetch([
      answer(409, { error: { code: 'EMAIL_TAKEN', message: 'Email taken' } }),
    ]);
    await expect(api.post('/auth/register-owner', {})).rejects.toMatchObject({
      message: expect.stringMatching(/already exists/),
    });
    global.fetch = scriptedFetch([answer(503, '<html>down</html>')]);
    await expect(api.get('/properties')).rejects.toMatchObject({ code: 'MAINTENANCE' });
    expect(heard).toContain('maintenance');
    stop();
  });

  test('a former tenant writing says read_only to the listeners', async () => {
    const heard = [];
    const stop = onApiEvent((name) => heard.push(name));
    global.fetch = scriptedFetch([
      answer(403, { error: { code: 'NO_ACTIVE_TENANCY', message: 'No active tenancy' } }),
    ]);
    await expect(api.post('/work-orders', {})).rejects.toMatchObject({ code: 'NO_ACTIVE_TENANCY' });
    expect(heard).toEqual(['read_only']);
    stop();
  });

  test('a GET that cannot reach the server tries again, then gives up', async () => {
    global.fetch = scriptedFetch([new TypeError('Network request failed')]);
    await expect(api.get('/properties')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(global.fetch).toHaveBeenCalledTimes(3);
    global.fetch = scriptedFetch([
      new TypeError('Network request failed'),
      answer(200, { properties: [] }),
    ]);
    expect(await api.get('/properties')).toEqual({ properties: [] });
  });

  test('a POST is never sent twice on a network error', async () => {
    global.fetch = scriptedFetch([new TypeError('Network request failed')]);
    await expect(api.post('/properties', { name: 'x' })).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('a request that hangs past the limit is a TIMEOUT', async () => {
    global.fetch = jest.fn(
      (url, init) =>
        new Promise((resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            const error = new Error('aborted');
            error.name = 'AbortError';
            reject(error);
          });
        }),
    );
    await expect(apiRequest('POST', '/x', { body: {}, timeout_ms: 5 })).rejects.toMatchObject({
      code: 'TIMEOUT',
    });
  });
});

describe('the refresh', () => {
  const expired_401 = () =>
    answer(401, { error: { code: 'TOKEN_INVALID', message: 'Token expired' } });

  test('one 401 refreshes once and tries again with the new token', async () => {
    setAuthToken('old', Date.now() + 10 * 60 * 1000);
    const refresher = jest.fn(async () => {
      setAuthToken('new', Date.now() + 15 * 60 * 1000);
      return 'new';
    });
    setTokenRefresher(refresher);
    global.fetch = scriptedFetch([expired_401(), answer(200, { ok: true })]);
    expect(await api.get('/me')).toEqual({ ok: true });
    expect(refresher).toHaveBeenCalledTimes(1);
    expect(global.fetch.calls[1].init.headers.Authorization).toBe('Bearer new');
  });

  test('three requests that all get a 401 share one refresh', async () => {
    setAuthToken('old', Date.now() + 10 * 60 * 1000);
    let release;
    const gate = new Promise((resolve) => (release = resolve));
    const refresher = jest.fn(async () => {
      await gate;
      setAuthToken('new', Date.now() + 15 * 60 * 1000);
      return 'new';
    });
    setTokenRefresher(refresher);
    global.fetch = jest.fn(async (url, init) =>
      init.headers.Authorization === 'Bearer old' ? expired_401() : answer(200, { url }),
    );
    const all = Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);
    await new Promise((resolve) => setTimeout(resolve, 5));
    release();
    const results = await all;
    expect(results.map((item) => item.url)).toEqual([base + '/a', base + '/b', base + '/c']);
    expect(refresher).toHaveBeenCalledTimes(1);
  });

  test('a token about to run out refreshes before the request goes out', async () => {
    setAuthToken('old', Date.now() + 10 * 1000);
    setTokenRefresher(async () => {
      setAuthToken('new', Date.now() + 15 * 60 * 1000);
      return 'new';
    });
    global.fetch = scriptedFetch([answer(200, {})]);
    await api.get('/me');
    expect(global.fetch.calls[0].init.headers.Authorization).toBe('Bearer new');
  });

  test('a turned-down refresh signs out and the request fails with that error', async () => {
    setAuthToken('old', Date.now() + 10 * 60 * 1000);
    const signedOut = jest.fn();
    setTokenRefresher(async () => {
      // AuthContext does this: clear the token, go to Login, then throw
      clearAuthToken();
      signedOut();
      throw new ApiError(401, 'REFRESH_TOKEN_INVALID', 'Your session ended. Please log in again.');
    });
    global.fetch = scriptedFetch([expired_401()]);
    await expect(api.get('/me')).rejects.toMatchObject({ code: 'REFRESH_TOKEN_INVALID' });
    expect(signedOut).toHaveBeenCalledTimes(1);
    expect(currentAuthToken()).toBeNull();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  test('a 401 that keeps coming after a good refresh fails once, with no loop', async () => {
    setAuthToken('old', Date.now() + 10 * 60 * 1000);
    const refresher = jest.fn(async () => {
      setAuthToken('new', Date.now() + 15 * 60 * 1000);
      return 'new';
    });
    setTokenRefresher(refresher);
    global.fetch = scriptedFetch([expired_401()]);
    await expect(api.get('/me')).rejects.toMatchObject({ status: 401 });
    expect(refresher).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  test('the token never shows up in an error message', async () => {
    setAuthToken('secret-token-value', Date.now() + 10 * 60 * 1000);
    setTokenRefresher(async () => {
      throw new ApiError(401, 'REFRESH_TOKEN_INVALID', 'Your session ended. Please log in again.');
    });
    global.fetch = scriptedFetch([expired_401()]);
    const error = await api.get('/me').catch((caught) => caught);
    expect(JSON.stringify({ message: error.message, code: error.code })).not.toMatch(/secret/);
  });
});
