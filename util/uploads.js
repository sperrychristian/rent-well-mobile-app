// photo uploads to rent-well-api (API.md, Uploads): sign, PUT the exact bytes, then attach the key
// step 1: shrink the photo on the phone (1600 px wide JPEG), step 2: check the size, step 3: POST /uploads/sign,
// step 4: PUT the bytes to the signed url with exactly its headers (no Authorization), with progress,
// step 5: a failed PUT signs again and tries once more, since the signed url may have run out
// download urls only last 5 minutes, so getAttachmentUrl keeps each one until a little before then
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { api } from './api';
import { ApiError } from './apiHelpers';

// the server's limit is 10 MB, a photo shrunk to 1600 px is almost always well under it
export const max_upload_bytes = 10 * 1024 * 1024;
export const max_photo_width = 1600;
export const photo_quality = 0.7;
const allowed_types = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];

function uploadError(code, message, status) {
  return new ApiError(status || 0, code, message);
}

// a smaller JPEG copy of the photo, or the original when it can't be shrunk (a failure here never stops the upload)
export async function preparePhoto(photo) {
  try {
    const context = ImageManipulator.manipulate(photo.uri);
    if (!photo.width || photo.width > max_photo_width) {
      context.resize({ width: max_photo_width });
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
async function readBytes(uri) {
  try {
    const response = await fetch(uri);
    return await response.blob();
  } catch {
    throw uploadError('UPLOAD_FAILED', "The photo couldn't be read. Try picking it again.");
  }
}

// the PUT, with XMLHttpRequest because fetch can't report progress
function putBytes(signed, blob, onProgress) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(signed.method || 'PUT', signed.uploadUrl);
    Object.keys(signed.headers || {}).forEach((name) => {
      request.setRequestHeader(name, signed.headers[name]);
    });
    if (request.upload && onProgress) {
      request.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(event.loaded / event.total);
        }
      };
    }
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) {
        resolve();
      } else {
        reject(
          uploadError(
            'UPLOAD_FAILED',
            "The photo didn't upload. Try sending it again.",
            request.status,
          ),
        );
      }
    };
    request.onerror = () =>
      reject(
        uploadError(
          'NETWORK_ERROR',
          "Can't reach the server. Check your connection and try again.",
        ),
      );
    request.ontimeout = () =>
      reject(
        uploadError('TIMEOUT', 'The upload took too long. Check your connection and try again.'),
      );
    request.timeout = 60000;
    request.send(blob);
  });
}

// photo is { uri, mime_type, width }, options.onProgress hears 0 to 1, gives back the attachment key
export async function uploadPhoto(photo, options) {
  const settings = options || {};
  const prepared = settings.skip_resize ? photo : await preparePhoto(photo);
  const blob = await readBytes(prepared.uri);
  const size_bytes = blob.size;
  if (!size_bytes) {
    throw uploadError('UPLOAD_FAILED', "The photo couldn't be read. Try picking it again.");
  }
  if (size_bytes > max_upload_bytes) {
    throw uploadError('PAYLOAD_TOO_LARGE', 'That photo is over 10 MB, even after shrinking it.');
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
      await putBytes(signed, blob, settings.onProgress);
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

const url_cache = new Map();
// a url is thrown out this long before it runs out, so an image never starts loading a dead link
const url_margin_ms = 30 * 1000;

export async function getAttachmentUrl(key) {
  if (!isAttachmentKey(key)) {
    return key;
  }
  const cached = url_cache.get(key);
  if (cached && cached.expires_at - url_margin_ms > Date.now()) {
    return cached.url;
  }
  const data = await api.get('/uploads/url', { query: { key: key } });
  url_cache.set(key, { url: data.url, expires_at: Date.parse(data.expiresAt) || Date.now() });
  return data.url;
}

export function forgetAttachmentUrl(key) {
  if (key) {
    url_cache.delete(key);
  } else {
    url_cache.clear();
  }
}
