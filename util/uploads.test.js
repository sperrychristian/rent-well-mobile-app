import {
  uploadPhoto,
  uploadPhotos,
  getAttachmentUrl,
  forgetAttachmentUrl,
  isAttachmentKey,
  max_upload_bytes,
  uploadOptionsFor,
  resolveFileUrl,
  urlForLog,
} from './uploads';
import { setAuthToken, clearAuthToken } from './authToken';
import { seededApi, uninstallFakeApi } from '../scripts/testing/fakeApi';

// util/uploads.js against the fake API: the photo is shrunk, signed with its exact size, PUT with exactly
// the signed headers and no token, retried once with a fresh signature, and its download url is cached

const ImageManipulator = jest.requireMock('expo-image-manipulator').ImageManipulator;
const FileSystem = jest.requireMock('expo-file-system/legacy');
let puts;
let put_statuses;

// the photo's bytes: the file on the phone has photo_size bytes, and each native PUT is remembered and answers
// with the next status in the list ('offline' throws like a dropped connection)
let photo_size;
function installFileUploads() {
  FileSystem.getInfoAsync.mockImplementation(async (uri) => ({
    exists: photo_size > 0,
    uri: uri,
    size: photo_size,
  }));
  FileSystem.copyAsync.mockClear();
  FileSystem.createUploadTask.mockImplementation((url, file_uri, options, callback) => ({
    uploadAsync: async () => {
      puts.push({ url: url, file_uri: file_uri, options: options });
      const status = put_statuses.length > 1 ? put_statuses.shift() : put_statuses[0];
      if (status === 'offline') {
        throw new Error('Unable to resolve host');
      }
      if (callback) {
        callback({ totalBytesSent: photo_size, totalBytesExpectedToSend: photo_size });
      }
      return { status: status, body: '', headers: {} };
    },
  }));
}

let server;

beforeEach(() => {
  server = seededApi();
  setAuthToken(server.issueSession('tenant-sam').tokens.accessToken, Date.now() + 600000);
  puts = [];
  put_statuses = [200];
  photo_size = 482113;
  installFileUploads();
  forgetAttachmentUrl();
  ImageManipulator.manipulate.mockClear();
});

afterEach(() => {
  clearAuthToken();
  uninstallFakeApi();
});

test('a photo is shrunk, signed with its exact size, and PUT with the signed headers and no token', async () => {
  const progress = [];
  const key = await uploadPhoto(
    { uri: 'file:///photo.heic', mime_type: 'image/heic', width: 4032 },
    { onProgress: (share) => progress.push(share) },
  );
  expect(ImageManipulator.manipulate).toHaveBeenCalledWith('file:///photo.heic');
  expect(isAttachmentKey(key)).toBe(true);
  expect(server.callsTo('POST', '/uploads/sign')[0].body).toEqual({
    contentType: 'image/jpeg',
    sizeBytes: 482113,
  });
  expect(puts).toHaveLength(1);
  expect(puts[0].options.httpMethod).toBe('PUT');
  expect(puts[0].options.headers).toEqual({ 'Content-Type': 'image/jpeg' });
  expect(puts[0].options.headers.Authorization).toBeUndefined();
  // the raw file, not multipart, and it's the shrunk copy that gets sent
  expect(puts[0].options.uploadType).toBe(FileSystem.FileSystemUploadType.BINARY_CONTENT);
  expect(puts[0].file_uri).toBe('file:///photo.heic#small');
  expect(progress.at(-1)).toBe(1);
});

test('a photo still over 10 MB after shrinking is turned away before anything is signed', async () => {
  photo_size = max_upload_bytes + 1;
  await expect(
    uploadPhoto({ uri: 'file:///big.jpg', mime_type: 'image/jpeg' }),
  ).rejects.toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  expect(server.callsTo('POST', '/uploads/sign')).toHaveLength(0);
});

test('a failed PUT signs again and tries once more', async () => {
  put_statuses = [403, 200];
  const key = await uploadPhoto({ uri: 'file:///photo.jpg', mime_type: 'image/jpeg' });
  expect(isAttachmentKey(key)).toBe(true);
  expect(server.callsTo('POST', '/uploads/sign')).toHaveLength(2);
  expect(puts).toHaveLength(2);
});

test('two failed tries give a clear error', async () => {
  put_statuses = ['offline'];
  await expect(
    uploadPhoto({ uri: 'file:///photo.jpg', mime_type: 'image/jpeg' }),
  ).rejects.toMatchObject({ code: 'NETWORK_ERROR', message: expect.stringMatching(/connection/) });
});

test('several photos go one at a time and the progress says which one', async () => {
  const heard = [];
  const keys = await uploadPhotos(
    [
      { uri: 'file:///a.jpg', mime_type: 'image/jpeg' },
      { uri: 'file:///b.jpg', mime_type: 'image/jpeg' },
    ],
    (number, total) => heard.push(number + '/' + total),
  );
  expect(keys).toHaveLength(2);
  expect(heard).toContain('1/2');
  expect(heard).toContain('2/2');
});

test('a download url is cached, a phone uri is used as is', async () => {
  const key = await uploadPhoto({ uri: 'file:///photo.jpg', mime_type: 'image/jpeg' });
  const first = await getAttachmentUrl(key);
  const second = await getAttachmentUrl(key);
  expect(first).toBe('https://files.rent-well.test/' + key);
  expect(second).toBe(first);
  expect(server.callsTo('GET', '/uploads/url')).toHaveLength(1);
  forgetAttachmentUrl(key);
  await getAttachmentUrl(key);
  expect(server.callsTo('GET', '/uploads/url')).toHaveLength(2);
  expect(await getAttachmentUrl('file:///local.jpg')).toBe('file:///local.jpg');
});

// the Android bug: fetch(file://).blob() answered "File not found" and that text went up as the photo.
// the bytes now never pass through fetch, and the size comes from the file itself
test('the photo is never read with fetch, so an error page can never be uploaded as the photo', async () => {
  const fetch_spy = jest.spyOn(global, 'fetch');
  await uploadPhoto({ uri: 'file:///photo.jpg', mime_type: 'image/jpeg' });
  const file_reads = fetch_spy.mock.calls.filter((call) => String(call[0]).startsWith('file:'));
  expect(file_reads).toHaveLength(0);
  expect(server.callsTo('POST', '/uploads/sign')[0].body.sizeBytes).toBe(482113);
  fetch_spy.mockRestore();
});

test('a photo file that is missing or empty stops before anything is signed', async () => {
  photo_size = 0;
  await expect(
    uploadPhoto({ uri: 'file:///gone.jpg', mime_type: 'image/jpeg' }),
  ).rejects.toMatchObject({ code: 'UPLOAD_FAILED' });
  expect(server.callsTo('POST', '/uploads/sign')).toHaveLength(0);
  expect(puts).toHaveLength(0);
});

test('a content:// photo is copied to a file first, since the native upload only reads files', async () => {
  ImageManipulator.manipulate.mockImplementationOnce(() => {
    throw new Error('cannot decode');
  });
  await uploadPhoto({ uri: 'content://media/external/images/7', mime_type: 'image/jpeg' });
  expect(FileSystem.copyAsync).toHaveBeenCalledWith({
    from: 'content://media/external/images/7',
    to: expect.stringMatching(/^file:\/\/\/cache\/upload-\d+\.jpg$/),
  });
  expect(puts[0].file_uri).toMatch(/^file:\/\/\/cache\/upload-/);
});

test('the PUT options are exactly the signed method and headers', () => {
  const options = uploadOptionsFor({
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg' },
    uploadUrl: 'http://10.0.0.5:4000/uploads/local?key=k&sig=s',
  });
  expect(options).toEqual({
    httpMethod: 'PUT',
    headers: { 'Content-Type': 'image/jpeg' },
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    sessionType: FileSystem.FileSystemSessionType.FOREGROUND,
  });
});

test('a relative file url gets the API base url, a full one is left alone', () => {
  const saved = process.env.EXPO_PUBLIC_API_BASE_URL;
  process.env.EXPO_PUBLIC_API_BASE_URL = 'http://10.0.0.5:4000/';
  expect(resolveFileUrl('/uploads/local?key=a&sig=b')).toBe(
    'http://10.0.0.5:4000/uploads/local?key=a&sig=b',
  );
  expect(resolveFileUrl('uploads/local?key=a')).toBe('http://10.0.0.5:4000/uploads/local?key=a');
  expect(resolveFileUrl('https://bucket.s3.amazonaws.com/a.jpg?X-Amz-Signature=1')).toBe(
    'https://bucket.s3.amazonaws.com/a.jpg?X-Amz-Signature=1',
  );
  expect(resolveFileUrl('')).toBeNull();
  expect(resolveFileUrl(undefined)).toBeNull();
  process.env.EXPO_PUBLIC_API_BASE_URL = saved;
});

test('a url in a log loses its query, so the signature is never printed', () => {
  expect(urlForLog('http://10.0.0.5:4000/uploads/local?key=a&expires=1&sig=secret')).toBe(
    'http://10.0.0.5:4000/uploads/local',
  );
  expect(urlForLog('https://bucket.s3.amazonaws.com/a.jpg?X-Amz-Signature=x#frag')).toBe(
    'https://bucket.s3.amazonaws.com/a.jpg',
  );
});

test('a tenant request with a photo uploads it and sends its key', async () => {
  const { createTenantWorkOrder } = require('./data/workOrders');
  const [key] = await uploadPhotos([{ uri: 'file:///leak.jpg', mime_type: 'image/jpeg' }]);
  const order = await createTenantWorkOrder({
    title: 'Leak',
    description: 'Under the sink',
    priority: 'Normal',
    photo_keys: [key],
  });
  expect(order.photos.map((photo) => photo.key)).toEqual([key]);
});
