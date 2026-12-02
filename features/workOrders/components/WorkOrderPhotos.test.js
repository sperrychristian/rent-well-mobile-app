import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import WorkOrderPhotos from './WorkOrderPhotos';

// assignment 14: the work order form's photo buttons. a no shows why inline (with Open Settings once the
// phone stops asking), a cancel shows nothing, and a picked photo lands on the form like before

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

const photo = { uri: 'file:///leak.jpg', mimeType: 'image/jpeg', fileSize: 1000 };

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

async function press(label) {
  await act(async () => {
    fireEvent.press(screen.getByText(label));
  });
}

test('the demo form keeps the one photo from the camera', async () => {
  const onChangePhotoUri = jest.fn();
  render(<WorkOrderPhotos photoUri={null} onChangePhotoUri={onChangePhotoUri} />);
  await press('Take photo');
  expect(onChangePhotoUri).toHaveBeenCalledWith('file:///leak.jpg');
  expect(screen.queryByTestId('photo-permission-notice')).toBeNull();
});

test('the real form adds library photos to its list', async () => {
  const onChangePhotos = jest.fn();
  render(<WorkOrderPhotos multiple photos={[]} onChangePhotos={onChangePhotos} />);
  await press('Choose from library');
  expect(onChangePhotos).toHaveBeenCalledWith([
    { uri: 'file:///leak.jpg', mime_type: 'image/jpeg' },
  ]);
});

test('a denied camera explains why, and the library still works', async () => {
  ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({
    granted: false,
    canAskAgain: true,
  });
  const onChangePhotoUri = jest.fn();
  render(<WorkOrderPhotos photoUri={null} onChangePhotoUri={onChangePhotoUri} />);
  await press('Take photo');
  expect(screen.getByTestId('photo-permission-notice')).toBeTruthy();
  expect(screen.getByText(/needs the camera to take a photo of the problem/)).toBeTruthy();
  // it can still ask next time, so no Settings button yet
  expect(screen.queryByText('Open Settings')).toBeNull();
  expect(onChangePhotoUri).not.toHaveBeenCalled();
  await press('Choose from library');
  expect(onChangePhotoUri).toHaveBeenCalledWith('file:///leak.jpg');
  expect(screen.queryByTestId('photo-permission-notice')).toBeNull();
});

test('a library the phone will not ask about again offers Open Settings', async () => {
  ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
    granted: false,
    canAskAgain: false,
  });
  const open_settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  render(<WorkOrderPhotos photoUri={null} onChangePhotoUri={jest.fn()} />);
  await press('Choose from library');
  expect(screen.getByText(/turn it on for Rent Well in Settings/)).toBeTruthy();
  await press('Open Settings');
  expect(open_settings).toHaveBeenCalledTimes(1);
  // Got it puts the note away
  await press('Got it');
  expect(screen.queryByTestId('photo-permission-notice')).toBeNull();
});

test('closing the camera is quiet: no photo, no message', async () => {
  ImagePicker.launchCameraAsync.mockResolvedValue({ canceled: true, assets: null });
  const onChangePhotoUri = jest.fn();
  render(<WorkOrderPhotos photoUri={null} onChangePhotoUri={onChangePhotoUri} />);
  await press('Take photo');
  expect(onChangePhotoUri).not.toHaveBeenCalled();
  expect(screen.queryByTestId('photo-permission-notice')).toBeNull();
});
