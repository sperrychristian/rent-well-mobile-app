import { Alert } from 'react-native';
import { render, screen, fireEvent, act, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import App, { forgetNavigationState } from '../../App';
import { navigation_ref } from '../../util/navigationRef';
import { setActiveScheme } from '../../constants/theme';
import {
  seededApi,
  signInAs,
  test_session_key,
  uninstallFakeApi,
} from '../../scripts/testing/fakeApi';
import { resetRefreshWindow } from './utils/profilePhoto';

// profile photos on the real App: a landlord picks a photo in Settings, it uploads and shows right away,
// the saved session never keeps the 5 minute url, an error says what went wrong and Retry works, Remove asks
// first, and the demo keeps its photo on the phone with no server

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve()),
  hideAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('@expo-google-fonts/fraunces', () => ({
  useFonts: () => [true, null],
  Fraunces_400Regular: 1,
  Fraunces_500Medium: 1,
}));
jest.mock('@expo-google-fonts/dm-sans', () => ({
  DMSans_400Regular: 1,
  DMSans_500Medium: 1,
  DMSans_600SemiBold: 1,
}));
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.setTimeout(60000);

const FileSystem = jest.requireMock('expo-file-system/legacy');
const picked = { uri: 'file:///picked.jpg', mimeType: 'image/jpeg', width: 3000, height: 3000 };
let server;

// lets the requests and timers finish
async function settle(rounds) {
  for (let index = 0; index < (rounds || 8); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

// the profile card in Settings
function card() {
  return within(screen.getByTestId('profile-photo'));
}

// whether the card's circle shows a photo right now
function cardShowsPhoto() {
  return card().queryAllByTestId('avatar-photo', { includeHiddenElements: true }).length > 0;
}

async function openSettingsAs(user_id) {
  await signInAs(server, user_id);
  forgetNavigationState();
  render(<App />);
  await settle(14);
  act(() => navigation_ref.navigate('Settings'));
  await settle();
}

beforeEach(async () => {
  await AsyncStorage.clear();
  forgetNavigationState();
  setActiveScheme('light');
  resetRefreshWindow();
  // the picker and upload counts start at zero for every test
  jest.clearAllMocks();
  server = seededApi();
  ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
    granted: true,
    canAskAgain: true,
  });
  ImagePicker.requestCameraPermissionsAsync.mockResolvedValue({ granted: true, canAskAgain: true });
  ImagePicker.launchImageLibraryAsync.mockResolvedValue({ canceled: false, assets: [picked] });
  ImagePicker.launchCameraAsync.mockResolvedValue({ canceled: false, assets: [picked] });
  FileSystem.getInfoAsync.mockImplementation(async (uri) => ({
    exists: true,
    uri: uri,
    size: 52000,
  }));
  FileSystem.createUploadTask.mockImplementation(() => ({
    uploadAsync: async () => ({ status: 200, body: '', headers: {} }),
  }));
  // every alert taps its last button (Remove)
  jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
    const last = (buttons || [])[buttons.length - 1];
    if (last && last.onPress) {
      last.onPress();
    }
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  uninstallFakeApi();
});

describe('a signed-in landlord', () => {
  test('picks a square photo, it uploads and shows, and the saved session has no url', async () => {
    await openSettingsAs('owner-taylor');
    expect(cardShowsPhoto()).toBe(false);
    fireEvent.press(card().getByText('Choose from library'));
    await settle();

    // the picker was asked for a square crop
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledWith(
      expect.objectContaining({ allowsEditing: true, aspect: [1, 1] }),
    );
    expect(server.state.users['owner-taylor'].avatar_key).toMatch(/^attachments\/owner-taylor\//);
    expect(cardShowsPhoto()).toBe(true);
    expect(card().getByText('Remove photo')).toBeTruthy();

    // the url only lives in memory
    const saved = JSON.parse(await AsyncStorage.getItem(test_session_key));
    expect(saved.user.avatarUrl).toBeUndefined();
    expect(JSON.stringify(saved)).not.toContain('sig=');
  });

  test('after a relaunch the photo comes back from GET /me, not from storage', async () => {
    server.state.uploads = {
      'attachments/owner-taylor/file-1.jpg': { size: 52000, contentType: 'image/jpeg' },
    };
    server.state.users['owner-taylor'].avatar_key = 'attachments/owner-taylor/file-1.jpg';
    await openSettingsAs('owner-taylor');
    expect(cardShowsPhoto()).toBe(true);
  });

  test('an error shows its own words, and Retry sends the same photo again', async () => {
    await openSettingsAs('owner-taylor');
    server.fetch.failNext(/\/users\/me\/avatar/, 400, 'AVATAR_TOO_LARGE', 'POST');
    fireEvent.press(card().getByText('Take a photo'));
    await settle();
    expect(
      card().getByText('That photo is too big. Pick a smaller one, or take a new one.'),
    ).toBeTruthy();
    expect(server.state.users['owner-taylor'].avatar_key || null).toBeNull();

    fireEvent.press(card().getByText('Retry'));
    await settle();
    expect(server.state.users['owner-taylor'].avatar_key).toMatch(/^attachments\/owner-taylor\//);
    expect(
      card().queryByText('That photo is too big. Pick a smaller one, or take a new one.'),
    ).toBeNull();
    expect(cardShowsPhoto()).toBe(true);
  });

  test('a denied library shows the note instead of an error', async () => {
    ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
      granted: false,
      canAskAgain: false,
    });
    await openSettingsAs('owner-taylor');
    fireEvent.press(card().getByText('Choose from library'));
    await settle();
    expect(screen.getByTestId('profile-photo-notice')).toBeTruthy();
    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  });

  test('Remove asks first, then deletes it and the initials come back', async () => {
    server.state.uploads = {
      'attachments/owner-taylor/file-1.jpg': { size: 52000, contentType: 'image/jpeg' },
    };
    server.state.users['owner-taylor'].avatar_key = 'attachments/owner-taylor/file-1.jpg';
    await openSettingsAs('owner-taylor');
    fireEvent.press(card().getByText('Remove photo'));
    await settle();
    expect(Alert.alert).toHaveBeenCalledWith(
      'Remove your profile photo?',
      expect.any(String),
      expect.any(Array),
    );
    expect(server.callsTo('DELETE', '/users/me/avatar')).toHaveLength(1);
    expect(server.state.users['owner-taylor'].avatar_key).toBeNull();
    expect(cardShowsPhoto()).toBe(false);
    expect(card().queryByText('Remove photo')).toBeNull();
  });
});

describe('where the photo shows', () => {
  test("Sam's photo shows on the landlord's Messages, Tenants, and work orders, and a dead url reloads", async () => {
    server.state.users['tenant-sam'].avatar_key = 'attachments/tenant-sam/file-1.jpg';
    await signInAs(server, 'owner-taylor');
    forgetNavigationState();
    render(<App />);
    await settle(14);

    act(() => navigation_ref.navigate('Messages'));
    await settle();
    const sam_photo = () =>
      screen
        .queryAllByTestId('avatar-photo', { includeHiddenElements: true })
        .filter((node) => String(node.props.source.uri).includes('tenant-sam'));
    expect(sam_photo().length).toBeGreaterThan(0);

    // the url ran out: the initials show and the inbox reloads once for a fresh one
    const before = server.callsTo('GET', '/conversations').length;
    fireEvent(sam_photo()[0], 'error');
    await settle();
    expect(server.callsTo('GET', '/conversations').length).toBe(before + 1);

    act(() => navigation_ref.navigate('Tenants'));
    await settle();
    expect(sam_photo().length).toBeGreaterThan(0);

    act(() => navigation_ref.navigate('WorkOrders'));
    await settle();
    expect(sam_photo().length).toBeGreaterThan(0);
  });
});

describe('the demo', () => {
  test('keeps the picked photo on the phone, with no request at all', async () => {
    uninstallFakeApi();
    render(<App />);
    await settle();
    fireEvent.press(await screen.findByText('Try the Demo'));
    await settle();
    fireEvent.press(screen.getByLabelText('Demo as Landlord'));
    await settle();
    act(() => navigation_ref.navigate('Settings'));
    await settle();
    fireEvent.press(card().getByText('Choose from library'));
    await settle();
    expect(cardShowsPhoto()).toBe(true);
    const photo = card().getAllByTestId('avatar-photo', { includeHiddenElements: true })[0];
    expect(photo.props.source).toEqual({ uri: 'file:///picked.jpg' });
    expect(FileSystem.createUploadTask).not.toHaveBeenCalled();
    // final demo pass: the drawer's profile line shows the same photo and the demo landlord's name
    const drawer_profile = within(
      screen.getByTestId('drawer-profile', { includeHiddenElements: true }),
    );
    expect(
      drawer_profile.getAllByTestId('avatar-photo', { includeHiddenElements: true })[0].props
        .source,
    ).toEqual({ uri: 'file:///picked.jpg' });
    expect(drawer_profile.getByText('Taylor Brooks', { includeHiddenElements: true })).toBeTruthy();

    fireEvent.press(card().getByText('Remove photo'));
    await settle();
    expect(cardShowsPhoto()).toBe(false);
  });
});
