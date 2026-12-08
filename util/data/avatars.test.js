import { uploadAvatar, removeAvatar, avatar_width } from './avatars';
import { setAuthToken, clearAuthToken } from '../authToken';
import { seededApi, uninstallFakeApi } from '../../scripts/testing/fakeApi';

// profile photos: the same three steps as every other photo (sign, the native PUT of the exact file, then
// attach), in that order, through util/uploads.js. no fetch on the file, and nothing goes up that the server
// would turn away (a tiny file, a HEIC that couldn't be turned into a JPEG)

const ImageManipulator = jest.requireMock('expo-image-manipulator').ImageManipulator;
const FileSystem = jest.requireMock('expo-file-system/legacy');

let server;
let timeline;
let photo_size;

beforeEach(() => {
  server = seededApi();
  setAuthToken(server.issueSession('owner-taylor').tokens.accessToken, Date.now() + 600000);
  timeline = [];
  photo_size = 48213;
  FileSystem.getInfoAsync.mockImplementation(async (uri) => ({
    exists: photo_size > 0,
    uri: uri,
    size: photo_size,
  }));
  // every request in the order it went out: the API calls from the fake server, the PUT from the native upload
  const real_fetch = global.fetch;
  global.fetch = async (url, options) => {
    const path = String(url)
      .replace(/^https?:\/\/[^/]+/, '')
      .split('?')[0];
    timeline.push((options && options.method ? options.method : 'GET') + ' ' + path);
    return real_fetch(url, options);
  };
  FileSystem.createUploadTask.mockImplementation((url, file_uri, options) => ({
    uploadAsync: async () => {
      timeline.push('PUT ' + file_uri + ' ' + JSON.stringify(options.headers));
      return { status: 200, body: '', headers: {} };
    },
  }));
  ImageManipulator.manipulate.mockClear();
});

afterEach(() => {
  clearAuthToken();
  uninstallFakeApi();
});

test('sign, then PUT the file natively, then POST /users/me/avatar, in that order', async () => {
  const avatar_url = await uploadAvatar({
    uri: 'file:///picked.heic',
    mime_type: 'image/heic',
    width: 3024,
  });
  expect(timeline).toEqual([
    'POST /uploads/sign',
    'PUT file:///picked.heic#small {"Content-Type":"image/jpeg"}',
    'POST /users/me/avatar',
  ]);
  // shrunk to a small JPEG first, so a HEIC from the iPhone never goes up as a HEIC
  expect(ImageManipulator.manipulate).toHaveBeenCalledWith('file:///picked.heic');
  expect(server.callsTo('POST', '/uploads/sign')[0].body).toEqual({
    contentType: 'image/jpeg',
    sizeBytes: 48213,
  });
  const key = server.callsTo('POST', '/users/me/avatar')[0].body.key;
  expect(key).toMatch(/^attachments\/owner-taylor\//);
  expect(avatar_url).toContain(encodeURIComponent(key));
  expect(avatar_width).toBe(512);
});

test('a file under 100 bytes never gets signed or sent', async () => {
  photo_size = 14;
  await expect(
    uploadAvatar({ uri: 'file:///broken.jpg', mime_type: 'image/jpeg', width: 400 }),
  ).rejects.toMatchObject({ code: 'AVATAR_TOO_SMALL' });
  expect(timeline).toEqual([]);
});

test("a HEIC that couldn't be turned into a JPEG is refused on the phone", async () => {
  ImageManipulator.manipulate.mockImplementationOnce(() => {
    throw new Error('no decoder');
  });
  await expect(
    uploadAvatar({ uri: 'file:///picked.heic', mime_type: 'image/heic', width: 400 }),
  ).rejects.toMatchObject({ code: 'AVATAR_TYPE' });
  expect(timeline).toEqual([]);
});

test("the server's error code comes back on the error", async () => {
  server.fetch.failNext(/\/users\/me\/avatar/, 400, 'AVATAR_TOO_LARGE', 'POST');
  await expect(
    uploadAvatar({ uri: 'file:///picked.jpg', mime_type: 'image/jpeg', width: 400 }),
  ).rejects.toMatchObject({ code: 'AVATAR_TOO_LARGE' });
});

test('removing is a DELETE with no body', async () => {
  await removeAvatar();
  expect(timeline).toEqual(['DELETE /users/me/avatar']);
});
