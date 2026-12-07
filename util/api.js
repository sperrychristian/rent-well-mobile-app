// the one place the app talks to the Express API (rent-well-api), with plain fetch
// every protected call sends Authorization: Bearer <access token>, JSON goes in and comes out camelCase,
// and every failure turns into one ApiError (status, code, message, field_errors, request_id)
// the resource modules in util/data/ build on apiRequest, and screens and providers import from util/data
import { ApiError, parseApiError, buildQuery, apiMessage } from './apiHelpers';
import { apiBaseUrl } from '../constants/config';
import { freshAuthToken, forceRefresh, currentAuthToken } from './authToken';

// the tests shrink these so a retry doesn't make them wait
export const api_settings = {
  timeout_ms: 15000,
  // a GET that couldn't reach the server waits this long before each new try (2 more tries)
  retry_delays_ms: [500, 1500],
};

// things outside the request that want to hear about it: 'read_only' when a former tenant tried to write
const listeners = new Set();

// lets a screen listen for read_only and maintenance, and hands back the way to stop
export function onApiEvent(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// tells every listener, one broken listener can't stop the rest
function emit(event_name, payload) {
  listeners.forEach((listener) => {
    try {
      listener(event_name, payload);
    } catch {
      // a listener that breaks never breaks the request
    }
  });
}

// waits ms before the next try
function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// step 1: the full url, the base address comes from .env so the tests can point it anywhere
export function apiUrl(path, query) {
  const base = apiBaseUrl();
  if (!base) {
    throw new ApiError(0, 'NOT_CONFIGURED', apiMessage('NOT_CONFIGURED'));
  }
  return base + (path.startsWith('/') ? path : '/' + path) + buildQuery(query);
}

// step 2: one try with the time limit, no refresh logic in here
// gives back { response, data } or throws a network or timeout ApiError
async function send(method, url, body, token, settings) {
  const controller = new AbortController();
  const timer = setTimeout(
    () => controller.abort(),
    settings.timeout_ms || api_settings.timeout_ms,
  );
  const headers = { Accept: 'application/json', ...(settings.headers || {}) };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  // the token only ever goes to my own API from here, the photo PUT to a signed link skips this file on
  // purpose (util/uploads.js), since that link is the permission and S3 turns down a second kind of auth
  if (token) {
    headers.Authorization = 'Bearer ' + token;
  }
  let response;
  try {
    response = await fetch(url, {
      method: method,
      headers: headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    // an abort means my own timer ran out, anything else means the phone couldn't reach the server
    if (controller.signal.aborted || (error && error.name === 'AbortError')) {
      throw new ApiError(0, 'TIMEOUT', apiMessage('TIMEOUT'));
    }
    throw new ApiError(0, 'NETWORK_ERROR', apiMessage('NETWORK_ERROR'));
  } finally {
    clearTimeout(timer);
  }
  return response;
}

// the request id the server tags every answer with, so a bug report can point at the exact log line
function requestIdOf(response) {
  try {
    return (
      (response.headers && response.headers.get && response.headers.get('x-request-id')) || null
    );
  } catch {
    return null;
  }
}

// step 3: read the answer. 204 has no body, and a broken proxy might send something that isn't JSON
async function readAnswer(response, settings) {
  if (settings.as_text && response.ok) {
    return response.text();
  }
  let data = null;
  if (response.status !== 204) {
    try {
      const text = await response.text();
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
  }
  if (!response.ok) {
    const error = parseApiError(response.status, data);
    error.request_id = requestIdOf(response);
    throw error;
  }
  return data;
}

// a GET is safe to send twice, so only a GET gets another try when the network dropped
function isRetryable(method, error) {
  return method === 'GET' && (error.code === 'NETWORK_ERROR' || error.code === 'TIMEOUT');
}

// sends the request, and tries a GET again after a network blip or a 5xx
async function sendWithRetry(method, url, body, token, settings) {
  const delays = settings.retry === false ? [] : api_settings.retry_delays_ms;
  for (let attempt = 0; ; attempt++) {
    try {
      return await send(method, url, body, token, settings);
    } catch (error) {
      if (!isRetryable(method, error) || attempt >= delays.length) {
        throw error;
      }
      await wait(delays[attempt]);
    }
  }
}

// the token for this request, refreshed first when it's about to run out
// a refresh that was turned down already signed the person out, so the request stops right there
async function tokenForRequest() {
  try {
    return await freshAuthToken();
  } catch (error) {
    throw error && error.code
      ? error
      : new ApiError(401, 'UNAUTHORIZED', apiMessage('UNAUTHORIZED'));
  }
}

// the request every data module uses
// options: body, query, auth (false for the signed-out auth routes), as_text, headers, retry, timeout_ms
// a 401 with a token gets exactly one refresh (shared by every request that hits it at the same time)
// and one more try, a second 401 just fails, so there's never a loop
export async function apiRequest(method, path, options) {
  const settings = options || {};
  const url = apiUrl(path, settings.query);
  // no saved token means signed out, so the request just goes without the header and the server decides
  const use_token = settings.auth !== false && !!currentAuthToken();
  const token = use_token ? await tokenForRequest() : null;
  let response = await sendWithRetry(method, url, settings.body, token, settings);
  if (response.status === 401 && token) {
    let fresh;
    try {
      fresh = await forceRefresh();
    } catch (error) {
      // turned down for good (AuthContext signed out and went to Login), or no network for the refresh
      // (an AuthError from the refresh keeps its own code, like REFRESH_TOKEN_INVALID)
      throw error && error.code
        ? error
        : new ApiError(401, 'UNAUTHORIZED', apiMessage('UNAUTHORIZED'));
    }
    response = await sendWithRetry(method, url, settings.body, fresh, settings);
  }
  try {
    return await readAnswer(response, settings);
  } catch (error) {
    // a former tenant tried to write, so whoever shows the tenant's home can switch to read-only
    if (error.code === 'NO_ACTIVE_TENANCY') {
      emit('read_only', error);
    }
    if (error.code === 'MAINTENANCE') {
      emit('maintenance', error);
    }
    throw error;
  }
}

// small shortcuts so the data modules read like the routes in API.md
export const api = {
  get: (path, options) => apiRequest('GET', path, options),
  post: (path, body, options) => apiRequest('POST', path, { ...(options || {}), body: body }),
  put: (path, body, options) => apiRequest('PUT', path, { ...(options || {}), body: body }),
  patch: (path, body, options) => apiRequest('PATCH', path, { ...(options || {}), body: body }),
  delete: (path, options) => apiRequest('DELETE', path, options),
};
