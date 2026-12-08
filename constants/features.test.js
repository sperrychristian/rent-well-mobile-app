import {
  isRealSetting,
  isSwitchOn,
  googleSignInEnabled,
  appleSignInEnabled,
  pushNotificationsEnabled,
  use_inline_sheets,
  features,
} from './features';

// milestone 3 follow-ups: the build flags, checked without touching the real environment

const real_web = '123-web.apps.googleusercontent.com';
const real_ios = '123-ios.apps.googleusercontent.com';
const placeholder_web = 'REPLACE_WITH_GOOGLE_WEB_CLIENT_ID.apps.googleusercontent.com';
const placeholder_ios = 'REPLACE_WITH_GOOGLE_IOS_CLIENT_ID.apps.googleusercontent.com';

describe('settings and switches', () => {
  test('a real setting is not empty and not a REPLACE placeholder', () => {
    expect(isRealSetting(real_web)).toBe(true);
    expect(isRealSetting('')).toBe(false);
    expect(isRealSetting('   ')).toBe(false);
    expect(isRealSetting(undefined)).toBe(false);
    expect(isRealSetting(placeholder_web)).toBe(false);
    expect(isRealSetting('replace_me')).toBe(false);
  });

  test('a switch is on only for the word true', () => {
    expect(isSwitchOn('true')).toBe(true);
    expect(isSwitchOn(' TRUE ')).toBe(true);
    expect(isSwitchOn('1')).toBe(false);
    expect(isSwitchOn('yes')).toBe(false);
    expect(isSwitchOn('')).toBe(false);
    expect(isSwitchOn(undefined)).toBe(false);
  });
});

describe('google_sign_in', () => {
  test('the eas.json placeholders keep it off on both phones', () => {
    const env = {
      EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: placeholder_web,
      EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: placeholder_ios,
    };
    expect(googleSignInEnabled({ os: 'ios', env })).toBe(false);
    expect(googleSignInEnabled({ os: 'android', env })).toBe(false);
  });

  test('empty values keep it off', () => {
    expect(googleSignInEnabled({ os: 'android', env: {} })).toBe(false);
    expect(googleSignInEnabled({ os: 'ios', env: { EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: '' } })).toBe(
      false,
    );
  });

  test('Android needs only the web id, iOS needs the iOS id too', () => {
    const web_only = { EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: real_web };
    expect(googleSignInEnabled({ os: 'android', env: web_only })).toBe(true);
    expect(googleSignInEnabled({ os: 'ios', env: web_only })).toBe(false);
    expect(
      googleSignInEnabled({
        os: 'ios',
        env: { ...web_only, EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: placeholder_ios },
      }),
    ).toBe(false);
    expect(
      googleSignInEnabled({
        os: 'ios',
        env: { ...web_only, EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: real_ios },
      }),
    ).toBe(true);
  });

  test('never in the demo or on the web', () => {
    const env = {
      EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID: real_web,
      EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: real_ios,
    };
    expect(googleSignInEnabled({ os: 'ios', env, is_demo: true })).toBe(false);
    expect(googleSignInEnabled({ os: 'android', env, is_demo: true })).toBe(false);
    expect(googleSignInEnabled({ os: 'web', env })).toBe(false);
  });
});

describe('apple_sign_in', () => {
  test('off by default, even on an iPhone', () => {
    expect(appleSignInEnabled({ os: 'ios', env: {} })).toBe(false);
    expect(appleSignInEnabled({ os: 'ios', env: { EXPO_PUBLIC_APPLE_SIGN_IN: 'false' } })).toBe(
      false,
    );
  });

  test('on only on an iPhone with the switch, never on Android or in the demo', () => {
    const env = { EXPO_PUBLIC_APPLE_SIGN_IN: 'true' };
    expect(appleSignInEnabled({ os: 'ios', env })).toBe(true);
    expect(appleSignInEnabled({ os: 'android', env })).toBe(false);
    expect(appleSignInEnabled({ os: 'ios', env, is_demo: true })).toBe(false);
  });
});

describe('push_notifications', () => {
  test('off by default on both phones', () => {
    expect(pushNotificationsEnabled({ os: 'android', env: {} })).toBe(false);
    expect(pushNotificationsEnabled({ os: 'ios', env: {} })).toBe(false);
    expect(
      pushNotificationsEnabled({ os: 'android', env: { EXPO_PUBLIC_PUSH_ENABLED: 'REPLACE' } }),
    ).toBe(false);
  });

  test('the switch turns it on for both phones, never in the demo or on the web', () => {
    const env = { EXPO_PUBLIC_PUSH_ENABLED: 'true' };
    expect(pushNotificationsEnabled({ os: 'android', env })).toBe(true);
    expect(pushNotificationsEnabled({ os: 'ios', env })).toBe(true);
    expect(pushNotificationsEnabled({ os: 'ios', env, is_demo: true })).toBe(false);
    expect(pushNotificationsEnabled({ os: 'web', env })).toBe(false);
  });
});

describe('the flags object', () => {
  test('has every flag as a plain boolean, and the inline sheets start on', () => {
    Object.values(features).forEach((value) => expect(typeof value).toBe('boolean'));
    expect(use_inline_sheets).toBe(true);
    expect(features.use_inline_sheets).toBe(true);
  });
});
