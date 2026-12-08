// photo uploads to rent-well-api (API.md, Uploads): sign, PUT the exact bytes, then attach the key
// step 1: shrink the photo on the phone (1600 px wide JPEG), step 2: check the size, step 3: POST /uploads/sign,
// step 4: PUT the bytes to the signed url with exactly its headers (no Authorization), with progress,
// step 5: a failed PUT signs again and tries once more, since the signed url may have run out
// download urls only last 5 minutes, so getAttachmentUrl keeps each one until a little before then
// the PUT sends no login token on purpose: the signed url already says who may upload what (key, size, type),
// a token would leak my session to whatever host stores the file, and S3 turns down a second kind of auth
// the bytes go up through expo-file-system's native upload instead of fetch(uri).blob(), see fileSize below
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { api } from './api';
import { apiBaseUrl } from '../constants/config';
import { ApiError } from './apiHelpers';

// the server's limit is 10 MB, a photo shrunk to 1600 px is almost always well under it
export const max_upload_bytes = 10 * 1024 * 1024;
export const max_photo_width = 1600;
export const photo_quality = 0.7;
const allowed_types = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];

// an ApiError for a failed upload
function uploadError(code, message, status) {
  return new ApiError(status || 0, code, message);
}

// a smaller JPEG copy of the photo, or the original when it can't be shrunk (a failure here never stops the upload)
// profile photos: max_width is optional, a profile photo only needs to be a few hundred pixels wide
export async function preparePhoto(photo, max_width) {
  const widest = max_width || max_photo_width;
  try {
    const context = ImageManipulator.manipulate(photo.uri);
    if (!photo.width || photo.width > widest) {
      context.resize({ width: widest });
    }
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ compress: photo_quality, format: SaveFormat.JPEG });
    return { uri: saved.uri, mime_type: 'image/jpeg' };
  } catch {
    console.log('Could not shrink the photo, sending it as it is');
    const type = allowed_types.includes(photo.mime_type) ? photo.mime_type : 'image/jpeg';
    return { uri: photo.uri, mime_type: type };
  }
}

// the photo's bytes, read from the phone, the size has to be exact or the server turns the upload away
// Android bug fix: this used fetch(uri).blob(), and on an Android phone in Expo Go that fetch answered a
// file:// photo with the text "File not found" (14 bytes). Nothing checked it, so the server saved that text
// as the .jpg and the photo never showed. Now the size comes from the file itself and the native side sends it
async function fileSize(uri) {
  let info;
  try {
    info = await FileSystem.getInfoAsync(uri);
  } catch {
    info = null;
  }
  if (!info || !info.exists || !info.size) {
    throw uploadError('UPLOAD_FAILED', "The photo couldn't be read. Try picking it again.");
  }
  return info.size;
}

// the native upload only reads file:// paths, a content:// photo from the Android library is copied to the
// cache first (a shrunk photo is already a file:// copy, so this only matters when shrinking failed)
export async function localFileUri(uri) {
  if (typeof uri === 'string' && uri.startsWith('file://')) {
    return uri;
  }
  const copy_uri = FileSystem.cacheDirectory + 'upload-' + Date.now() + '.jpg';
  try {
    await FileSystem.copyAsync({ from: uri, to: copy_uri });
    return copy_uri;
  } catch {
    throw uploadError('UPLOAD_FAILED', "The photo couldn't be read. Try picking it again.");
  }
}

// what the PUT sends, pulled out so a test can check it: the raw file (not multipart), exactly the signed
// headers (so Content-Type is image/jpeg and there's no Authorization), and the signed method
export function uploadOptionsFor(signed) {
  return {
    httpMethod: signed.method || 'PUT',
    headers: { ...(signed.headers || {}) },
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    sessionType: FileSystem.FileSystemSessionType.FOREGROUND,
  };
}

// the PUT, with expo-file-system's native upload, which reads the file on the native side and sends its real
// bytes (no Blob in JavaScript) and still reports progress
async function putFile(signed, file_uri, onProgress) {
  const task = FileSystem.createUploadTask(
    signed.uploadUrl,
    file_uri,
    uploadOptionsFor(signed),
    (event) => {
      if (onProgress && event && event.totalBytesExpectedToSend > 0) {
        onProgress(event.totalBytesSent / event.totalBytesExpectedToSend);
      }
    },
  );
  let result;
  try {
    result = await task.uploadAsync();
  } catch {
    throw uploadError(
      'NETWORK_ERROR',
      "Can't reach the server. Check your connection and try again.",
    );
  }
  if (!result || result.status < 200 || result.status >= 300) {
    throw uploadError(
      'UPLOAD_FAILED',
      "The photo didn't upload. Try sending it again.",
      result ? result.status : 0,
    );
  }
  if (onProgress) {
    onProgress(1);
  }
}

// photo is { uri, mime_type, width }, options.onProgress hears 0 to 1, gives back the attachment key
// profile photos added a few options, every other photo leaves them out and works the same as before:
// max_width (how wide the shrunk copy is), types (what may be sent, a photo that couldn't be turned into
// one of them is refused here instead of being sent with a made-up type), and min_bytes (a file smaller than
// that can't be a real photo, so it never goes up, the same guard as the Android 14 byte bug)
export async function uploadPhoto(photo, options) {
  const settings = options || {};
  const prepared = settings.skip_resize ? photo : await preparePhoto(photo, settings.max_width);
  const file_uri = await localFileUri(prepared.uri);
  const size_bytes = await fileSize(file_uri);
  if (size_bytes > max_upload_bytes) {
    throw uploadError('PAYLOAD_TOO_LARGE', 'That photo is over 10 MB, even after shrinking it.');
  }
  if (settings.min_bytes && size_bytes < settings.min_bytes) {
    throw uploadError('AVATAR_TOO_SMALL', "That photo couldn't be read. Try picking it again.");
  }
  if (settings.types && !settings.types.includes(prepared.mime_type)) {
    throw uploadError('AVATAR_TYPE', "That photo is in a format Rent Well can't use.");
  }
  const content_type = allowed_types.includes(prepared.mime_type)
    ? prepared.mime_type
    : 'image/jpeg';
  let last_error = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const signed = await api.post('/uploads/sign', {
      contentType: content_type,
      sizeBytes: size_bytes,
    });
    try {
      await putFile(signed, file_uri, settings.onProgress);
      return signed.key;
    } catch (error) {
      last_error = error;
    }
  }
  throw last_error;
}

// several photos one at a time, onProgress hears (photo number, how many, share of this one)
export async function uploadPhotos(photos, onProgress) {
  const keys = [];
  const list = photos || [];
  for (let index = 0; index < list.length; index++) {
    if (onProgress) {
      onProgress(index + 1, list.length, 0);
    }
    keys.push(
      await uploadPhoto(list[index], {
        onProgress: (share) => onProgress && onProgress(index + 1, list.length, share),
      }),
    );
  }
  return keys;
}

// ----- showing an attachment -----

// keys the server made look like attachments/<user id>/<uuid>.jpg, anything else is a photo on the phone
export function isAttachmentKey(key) {
  return typeof key === 'string' && key.startsWith('attachments/');
}

// the server sends a full url, but a path like /uploads/local?... gets the API's base url in front, so the
// Image always gets something the phone can reach
export function resolveFileUrl(url) {
  if (typeof url !== 'string' || url === '') {
    return null;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    return url;
  }
  const base = (apiBaseUrl() || '').replace(/\/+$/, '');
  return base + (url.startsWith('/') ? url : '/' + url);
}

// a url safe to print: no query string, since that's where the signature lives
export function urlForLog(url) {
  return typeof url === 'string' ? url.split('?')[0].split('#')[0] : String(url);
}

const url_cache = new Map();
// a url is thrown out this long before it runs out, so an image never starts loading a dead link
const url_margin_ms = 30 * 1000;

// a signed link for an uploaded photo, cached until it's close to expiring
export async function getAttachmentUrl(key) {
  if (!isAttachmentKey(key)) {
    return key;
  }
  const cached = url_cache.get(key);
  if (cached && cached.expires_at - url_margin_ms > Date.now()) {
    return cached.url;
  }
  const data = await api.get('/uploads/url', { query: { key: key } });
  const url = resolveFileUrl(data && data.url);
  if (!url) {
    throw uploadError('NOT_FOUND', "That photo couldn't be found.");
  }
  url_cache.set(key, { url: url, expires_at: Date.parse(data.expiresAt) || Date.now() });
  return url;
}

// forgets a photo's cached link so the next view asks for a fresh one
export function forgetAttachmentUrl(key) {
  if (key) {
    url_cache.delete(key);
  } else {
    url_cache.clear();
  }
}
