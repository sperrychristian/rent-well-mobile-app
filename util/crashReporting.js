// Phase 6: optional crash reporting with Sentry, only when EXPO_PUBLIC_SENTRY_DSN is set, never in the demo's
// logic or in tests. No names, emails, tokens, request bodies, or screen params ever leave the phone:
// no default PII, no breadcrumbs from the console or fetch, and every event is scrubbed again before it goes
import * as Sentry from '@sentry/react-native';

let started = false;

// the Sentry DSN from .env, empty means crash reports stay off
export function sentryDsn() {
  return (process.env.EXPO_PUBLIC_SENTRY_DSN || '').trim();
}

// words that mark a value as private wherever it shows up in an event
const private_keys =
  /token|password|secret|authorization|cookie|email|name|phone|address|nonce|code/i;

// blanks out private fields (tokens, passwords, emails, names, addresses) before a report leaves the phone
function scrubValue(value, depth) {
  if (depth > 6 || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => scrubValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean = {};
    Object.keys(value).forEach((key) => {
      clean[key] = private_keys.test(key) ? '[removed]' : scrubValue(value[key], depth + 1);
    });
    return clean;
  }
  if (typeof value === 'string') {
    // emails and bearer tokens inside messages
    return value
      .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/g, 'Bearer [removed]');
  }
  return value;
}

// the event with the user cut down to the id only, and no request, breadcrumbs, or extra data that could hold PII
export function scrubEvent(event) {
  if (!event) {
    return event;
  }
  const clean = { ...event };
  clean.user = event.user && event.user.id ? { id: String(event.user.id) } : undefined;
  delete clean.request;
  delete clean.breadcrumbs;
  if (clean.extra) {
    clean.extra = scrubValue(clean.extra, 0);
  }
  if (clean.contexts) {
    clean.contexts = scrubValue(clean.contexts, 0);
  }
  if (clean.message) {
    clean.message = scrubValue(clean.message, 0);
  }
  if (clean.exception && Array.isArray(clean.exception.values)) {
    clean.exception = {
      ...clean.exception,
      values: clean.exception.values.map((item) => ({
        ...item,
        value: scrubValue(item.value, 0),
      })),
    };
  }
  return clean;
}

// called once at launch, does nothing without a DSN
export function startCrashReporting(options) {
  const settings = options || {};
  const dsn = settings.dsn !== undefined ? settings.dsn : sentryDsn();
  if (started || !dsn) {
    return false;
  }
  try {
    Sentry.init({
      dsn: dsn,
      sendDefaultPii: false,
      enableAutoSessionTracking: true,
      maxBreadcrumbs: 0,
      attachScreenshot: false,
      attachViewHierarchy: false,
      environment: settings.environment || (__DEV__ ? 'development' : 'production'),
      beforeSend: scrubEvent,
      beforeBreadcrumb: () => null,
    });
    started = true;
  } catch {
    // reporting can never stop the app from opening
  }
  return started;
}

// the error boundary's onError, a no-op until startCrashReporting ran with a DSN
export function reportCrash(error) {
  if (!started) {
    return;
  }
  try {
    Sentry.captureException(error);
  } catch {
    // nothing to do
  }
}

// only the account id goes along, so a crash can be matched to server logs without saying who it is
export function setCrashUser(user_id) {
  if (!started) {
    return;
  }
  try {
    Sentry.setUser(user_id ? { id: String(user_id) } : null);
  } catch {
    // nothing to do
  }
}

// for the tests
export function resetCrashReporting() {
  started = false;
}
