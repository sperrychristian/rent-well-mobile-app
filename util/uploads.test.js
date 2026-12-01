import {
  uploadPhoto,
  uploadPhotos,
  getAttachmentUrl,
  forgetAttachmentUrl,
  isAttachmentKey,
  max_upload_bytes,
} from './uploads';
import { setAuthToken, clearAuthToken } from './authToken';
import { seededApi, uninstallFakeApi } from '../scripts/testing/fakeApi';

// util/uploads.js against the fake API: the photo is shrunk, signed with its exact size, PUT with exactly
// the signed headers and no token, retried once with a fresh signature, and its download url is cached

const ImageManipulator = jest.requireMock('expo-image-manipulator').ImageManipulator;
const saved_xhr = global.XMLHttpRequest;
let puts;
let put_statuses;

// a pretend XMLHttpRequest that remembers each PUT and answers with the next status in the list
class FakeXhr {
  constructor() {
    this.headers = {};
    this.upload = {};
  }
  open(method, url) {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name, value) {
    this.headers[name] = value;
  }
  send(body) {
    puts.push({ method: this.method, url: this.url, headers: this.headers, size: body.size });
    const status = put_statuses.length > 1 ? put_statuses.shift() : put_statuses[0];
    setTimeout(() => {
      if (status === 'offline') {
        this.onerror();
        return;
      }
      if (this.upload.onprogress) {
        this.upload.onprogress({ lengthComputable: true, loaded: body.size, total: body.size });
      }
      this.status = status;
      this.onload();
    }, 0);
  }
}

// the photo's bytes: the fake API answers the api routes, a file:// read answers with a blob of this size
let photo_size;
function installPhotoReads(server) {
  const api_fetch = server.fetch;
  global.fetch = (url, init) => {
    if (String(url).startsWith('file://')) {
      return Promise.resolve({ blob: async () => ({ size: photo_size }) });
    }
    return api_fetch(url, init);
  };
}

let server;

beforeEach(() => {
  server = seededApi();
  installPhotoReads(server);
  setAuthToken(server.issueSession('tenant-sam').tokens.accessToken, Date.now() + 600000);
  puts = [];
  put_statuses = [200];
  photo_size = 482113;
  global.XMLHttpRequest = FakeXhr;
  forgetAttachmentUrl();
  ImageManipulator.manipulate.mockClear();
});

afterEach(() => {
  global.XMLHttpRequest = saved_xhr;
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
  expect(puts[0].method).toBe('PUT');
  expect(puts[0].headers).toEqual({ 'Content-Type': 'image/jpeg' });
  expect(puts[0].headers.Authorization).toBeUndefined();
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
