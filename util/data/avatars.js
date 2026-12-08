// profile photos on rent-well-api (API.md, Profile photos): the same sign and PUT as every other photo
// (util/uploads.js), then POST /users/me/avatar with the key. removing is DELETE /users/me/avatar
import { api } from '../api';
import { uploadPhoto, resolveFileUrl } from '../uploads';

// what the server takes for a profile photo. HEIC is refused there, so the photo is turned into a JPEG first
export const avatar_types = ['image/jpeg', 'image/png', 'image/webp'];
// the server refuses anything under 100 bytes, it can't be a real photo
export const avatar_min_bytes = 100;
// a profile photo shows at most about 120 points wide, 512 pixels is sharp on every phone and stays small
export const avatar_width = 512;

// photo is the picked { uri, mime_type, width }, gives back the new signed url (or null if the server sent none)
export async function uploadAvatar(photo, onProgress) {
  const key = await uploadPhoto(photo, {
    max_width: avatar_width,
    types: avatar_types,
    min_bytes: avatar_min_bytes,
    onProgress: onProgress,
  });
  const data = await api.post('/users/me/avatar', { key: key });
  return resolveFileUrl(data && data.avatarUrl);
}

// no photo anymore, the server deletes the file too (204, no body)
export async function removeAvatar() {
  await api.delete('/users/me/avatar');
}
