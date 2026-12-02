import * as ImagePicker from 'expo-image-picker';
import { pickPhotos, deniedMessage, photo_messages } from './photoPicker';

// assignment 14: the camera and library always ask right before they open, a cancel is quiet,
// and a no comes back with the reason (plus the Settings hint once the phone stops asking)

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const photo = { uri: 'file:///photo.jpg', mimeType: 'image/jpeg', fileSize: 1000 };

beforeEach(() => {
  jest.clearAllMocks();
  ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
  ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
    granted: true,
    canAskAgain: true,
  });
  ImagePicker.launchCameraAsync.mockResolvedValue({ canceled: false, assets: [photo] });
  ImagePicker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [photo] });
});

test('the camera asks for the camera first, then hands back the photo', async () => {
  const result = await pickPhotos('camera');
  expect(ImagePicker.requestCameraPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(ImagePicker.requestMediaLibraryPermissionsAsync).not.toHaveBeenCalled();
  expect(ImagePicker.launchCameraAsync).toHaveBeenCalledWith({ quality: 0.7 });
  expect(result).toEqual({ status: 'picked', assets: [photo] });
});

test('the library asks for the library first and passes the options through', async () => {
  await pickPhotos('library', { allowsMultipleSelection: true, selectionLimit: 3 });
  expect(ImagePicker.requestMediaLibraryPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith({
    mediaTypes: ['images'],
    quality: 0.7,
    allowsMultipleSelection: true,
    selectionLimit: 3,
  });
});

test('a denied camera never opens it and says why', async () => {
  ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({
    granted: false,
    canAskAgain: true,
  });
  const result = await pickPhotos('camera');
  expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
  expect(result).toEqual({
    status: 'denied',
    source: 'camera',
    can_ask_again: true,
    message: photo_messages.camera_denied,
  });
});

test('a library the phone will not ask about again adds the Settings hint', async () => {
  ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
    granted: false,
    canAskAgain: false,
  });
  const result = await pickPhotos('library');
  expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  expect(result.can_ask_again).toBe(false);
  expect(result.message).toBe(photo_messages.library_denied + photo_messages.settings_hint);
});

test('closing the camera or the library is a quiet cancel', async () => {
  ImagePicker.launchCameraAsync.mockResolvedValue({ canceled: true, assets: null });
  expect(await pickPhotos('camera')).toEqual({ status: 'canceled' });
  ImagePicker.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: [] });
  expect(await pickPhotos('library')).toEqual({ status: 'canceled' });
});

test('a camera that cannot open (the Simulator) is a message, not a crash', async () => {
  ImagePicker.launchCameraAsync.mockRejectedValue(new Error('Camera not available on simulator'));
  expect(await pickPhotos('camera')).toEqual({
    status: 'error',
    message: photo_messages.camera_failed,
  });
});

test('the denied words name what still works', () => {
  expect(deniedMessage('camera', true)).toMatch(/library/);
  expect(deniedMessage('library', true)).toMatch(/take a new photo/);
  expect(deniedMessage('camera', false)).toMatch(/Settings/);
});
