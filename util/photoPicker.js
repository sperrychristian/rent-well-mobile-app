// assignment 14: one way to get photos from the camera or the library, used by the work order form and the
// tenant's request screen. it asks for the permission right before the picker opens and hands back a plain
// result, so a denied permission shows a message and a cancel just does nothing
// the wrapped picker, not expo-image-picker itself, so coming back from the camera never trips the Face ID lock
import { ImagePicker } from './systemPickers';

export const photo_messages = {
  camera_denied:
    'Rent Well needs the camera to take a photo of the problem so it can be fixed faster. ' +
    'You can still choose a photo from your library, or send it without one.',
  library_denied:
    'Rent Well needs your photo library to attach a photo you already took. ' +
    'You can still take a new photo, or send it without one.',
  settings_hint: ' Access was turned off, so turn it on for Rent Well in Settings.',
  camera_failed: "The camera couldn't open on this device. Try Choose from library instead.",
  library_failed: "Your photo library couldn't open. Try again, or take a new photo.",
};

// the words for a denied permission, with the Settings hint when the phone won't ask again
export function deniedMessage(source, can_ask_again) {
  const base = source === 'camera' ? photo_messages.camera_denied : photo_messages.library_denied;
  return can_ask_again ? base : base + photo_messages.settings_hint;
}

// source is 'camera' or 'library', options go straight to the picker (quality, multiple selection)
// result: { status: 'picked', assets } | { status: 'canceled' }
//   | { status: 'denied', source, can_ask_again, message } | { status: 'error', message }
export async function pickPhotos(source, options) {
  const use_camera = source === 'camera';
  let permission;
  try {
    permission = use_camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  } catch (error) {
    console.log('Could not ask for photo access', error.message);
    return {
      status: 'error',
      message: use_camera ? photo_messages.camera_failed : photo_messages.library_failed,
    };
  }
  // I check permission first so the app can explain a no instead of the picker failing quietly
  // canAskAgain false means the phone won't show the prompt anymore (a second no on Android, or turned off
  // in Settings), and that's the case where the note needs the Open Settings button
  if (!permission || !permission.granted) {
    const can_ask_again = !permission || permission.canAskAgain !== false;
    return {
      status: 'denied',
      source: source,
      can_ask_again: can_ask_again,
      message: deniedMessage(source, can_ask_again),
    };
  }
  let result;
  try {
    result = use_camera
      ? await ImagePicker.launchCameraAsync({ quality: 0.7, ...options })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          quality: 0.7,
          ...options,
        });
  } catch (error) {
    // the iOS Simulator has no camera, and that throws instead of canceling
    console.log('The picker did not open', error.message);
    return {
      status: 'error',
      message: use_camera ? photo_messages.camera_failed : photo_messages.library_failed,
    };
  }
  // closing the camera or the library is a normal choice, not an error, so the screen just stays as it was
  if (!result || result.canceled || !result.assets || result.assets.length === 0) {
    return { status: 'canceled' };
  }
  return { status: 'picked', assets: result.assets };
}
