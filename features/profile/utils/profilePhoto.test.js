import {
  avatarErrorMessage,
  demoAvatarFor,
  profileDeniedMessage,
  profile_picker_options,
  refreshOnce,
  resetRefreshWindow,
  refresh_window_ms,
} from './profilePhoto';

// profile photos: the words for each error, the demo's photo lookup, and the reload window

describe('avatarErrorMessage', () => {
  test.each([
    ['AVATAR_TYPE', /format/],
    ['AVATAR_TOO_SMALL', /couldn't be read/],
    ['AVATAR_TOO_LARGE', /too big/],
    ['PAYLOAD_TOO_LARGE', /too big/],
    ['ATTACHMENT_INVALID', /didn't finish uploading/],
    ['UPLOAD_FAILED', /didn't upload/],
    ['NETWORK_ERROR', /connection/],
  ])('%s has its own sentence', (code, words) => {
    expect(avatarErrorMessage({ code })).toMatch(words);
  });

  test('anything else still says something useful', () => {
    expect(avatarErrorMessage({ code: 'SOMETHING_NEW' })).toBe(
      "Your photo didn't save. Try again.",
    );
    expect(avatarErrorMessage(null)).toBe("Your photo didn't save. Try again.");
  });
});

test('the picker crops a square', () => {
  expect(profile_picker_options).toMatchObject({ allowsEditing: true, aspect: [1, 1] });
});

test('the permission note adds the Settings hint only when the phone stopped asking', () => {
  expect(profileDeniedMessage('camera', true)).toMatch(/camera/);
  expect(profileDeniedMessage('camera', true)).not.toMatch(/Settings/);
  expect(profileDeniedMessage('library', false)).toMatch(/Settings/);
});

describe('demoAvatarFor', () => {
  const avatars = { owner: 'file:///landlord.jpg', tenant: 'file:///sam.jpg' };

  test('the demo landlord and Sam get their side photo, anyone else none', () => {
    expect(demoAvatarFor(avatars, { id: 'demo-owner', name: 'Taylor Brooks' })).toBe(
      'file:///landlord.jpg',
    );
    expect(demoAvatarFor(avatars, { id: 'demo-tenant-sam', name: 'Sam Rivera' })).toBe(
      'file:///sam.jpg',
    );
    // a demo work order only knows Sam by name
    expect(demoAvatarFor(avatars, { id: null, name: 'Sam Rivera' })).toBe('file:///sam.jpg');
    expect(demoAvatarFor(avatars, { id: 'demo-tenant-jordan', name: 'Jordan Lee' })).toBeNull();
    expect(demoAvatarFor(null, { id: 'demo-owner' })).toBeNull();
    expect(demoAvatarFor(avatars, null)).toBeNull();
  });
});

describe('refreshOnce', () => {
  beforeEach(resetRefreshWindow);

  test('runs a reload once per window for each kind of data', () => {
    const reload = jest.fn();
    expect(refreshOnce('tenants', reload, 1000)).toBe(true);
    expect(refreshOnce('tenants', reload, 2000)).toBe(false);
    expect(refreshOnce('conversations', reload, 2000)).toBe(true);
    expect(refreshOnce('tenants', reload, 1000 + refresh_window_ms)).toBe(true);
  });

  test('a missing reload does nothing', () => {
    expect(refreshOnce('me', null, 1000)).toBe(false);
  });
});
