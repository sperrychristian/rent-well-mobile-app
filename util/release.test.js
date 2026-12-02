import fs from 'fs';
import path from 'path';
import {
  startCrashReporting,
  reportCrash,
  setCrashUser,
  scrubEvent,
  resetCrashReporting,
} from './crashReporting';

// Phase 6: the release setup. Sentry stays off without a DSN and scrubs personal details when it's on,
// and eas.json and app.json have what TestFlight needs, with no secret in either

const Sentry = jest.requireMock('@sentry/react-native');
const root = path.join(__dirname, '..');
const app_json = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
const eas_json = JSON.parse(fs.readFileSync(path.join(root, 'eas.json'), 'utf8'));
const app_config = require('../app.config');

beforeEach(() => {
  jest.clearAllMocks();
  resetCrashReporting();
  delete process.env.EXPO_PUBLIC_SENTRY_DSN;
});

describe('crash reporting', () => {
  test('without a DSN nothing starts and nothing is sent', () => {
    expect(startCrashReporting()).toBe(false);
    reportCrash(new Error('boom'));
    setCrashUser('owner-1');
    expect(Sentry.init).not.toHaveBeenCalled();
    expect(Sentry.captureException).not.toHaveBeenCalled();
    expect(Sentry.setUser).not.toHaveBeenCalled();
  });

  test('with a DSN it starts once, with no default PII and no breadcrumbs', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://key@o1.ingest.sentry.io/1';
    expect(startCrashReporting()).toBe(true);
    startCrashReporting();
    expect(Sentry.init).toHaveBeenCalledTimes(1);
    const options = Sentry.init.mock.calls[0][0];
    expect(options.sendDefaultPii).toBe(false);
    expect(options.maxBreadcrumbs).toBe(0);
    expect(options.beforeBreadcrumb()).toBeNull();
    reportCrash(new Error('boom'));
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
    setCrashUser('owner-1');
    expect(Sentry.setUser).toHaveBeenCalledWith({ id: 'owner-1' });
  });

  test('an event keeps only the user id, and loses emails, tokens, and the request', () => {
    const clean = scrubEvent({
      user: { id: 'u1', email: 'robin@example.com', username: 'Robin' },
      request: { url: 'https://api/x', data: { password: 'p' } },
      breadcrumbs: [{ message: 'tapped' }],
      message: 'failed for robin@example.com',
      extra: { accessToken: 'abc', count: 2, nested: { name: 'Robin' } },
      exception: { values: [{ type: 'Error', value: 'Bearer abc.def failed' }] },
    });
    expect(clean.user).toEqual({ id: 'u1' });
    expect(clean.request).toBeUndefined();
    expect(clean.breadcrumbs).toBeUndefined();
    expect(clean.message).toBe('failed for [email]');
    expect(clean.extra).toEqual({
      accessToken: '[removed]',
      count: 2,
      nested: { name: '[removed]' },
    });
    expect(clean.exception.values[0].value).toBe('Bearer [removed] failed');
  });
});

describe('the build config', () => {
  test('three build profiles with their API, a channel each, and autoIncrement on production', () => {
    const build = eas_json.build;
    expect(build.development.developmentClient).toBe(true);
    expect(build.preview.distribution).toBe('internal');
    ['development', 'preview', 'production'].forEach((name) => {
      expect(build[name].channel).toBe(name);
      expect(build[name].env.EXPO_PUBLIC_API_BASE_URL).toMatch(/^https:\/\//);
    });
    expect(build.production.autoIncrement).toBe(true);
    expect(build.base.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID).toBeDefined();
    expect(eas_json.submit.production.ios).toBeDefined();
  });

  test('no secret in eas.json or app.json', () => {
    const text = JSON.stringify(eas_json) + JSON.stringify(app_json);
    expect(text).not.toMatch(
      /sk_(test|live)_|whsec_|SEED_ACCOUNT_PASSWORD|SENTRY_AUTH_TOKEN|-----BEGIN/,
    );
  });

  test('app.json has the bundle id placeholder, runtime policy, scheme, and plain usage strings', () => {
    expect(app_json.ios.bundleIdentifier).toBe('com.rentwell.app');
    expect(app_json.runtimeVersion).toEqual({ policy: 'appVersion' });
    expect(app_json.scheme).toBe('rentwell');
    expect(app_json.ios.infoPlist.NSFaceIDUsageDescription).toMatch(/^Rent Well uses Face ID/);
    const plugin_names = app_json.plugins.map((plugin) =>
      Array.isArray(plugin) ? plugin[0] : plugin,
    );
    ['expo-updates', 'expo-dev-client', 'expo-notifications'].forEach((name) =>
      expect(plugin_names).toContain(name),
    );
    expect(fs.existsSync(path.join(root, app_json.icon))).toBe(true);
  });

  test('over-the-air updates turn on only with a real EAS project id', () => {
    const config = (project_id) =>
      app_config({ config: { ...app_json, extra: { eas: { projectId: project_id } } } });
    expect(config('REPLACE_WITH_EAS_PROJECT_ID').updates).toBeUndefined();
    expect(config('1234-abcd').updates.url).toBe('https://u.expo.dev/1234-abcd');
  });
});
