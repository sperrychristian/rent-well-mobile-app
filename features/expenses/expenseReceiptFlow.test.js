import { Alert } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import App, { forgetNavigationState } from '../../App';
import { navigation_ref } from '../../util/navigationRef';
import { setActiveScheme } from '../../constants/theme';
import { seededApi, signInAs, uninstallFakeApi } from '../../scripts/testing/fakeApi';
import { maxReceipts, receiptPlan, receiptDeniedMessage } from './utils/expenseReceipts';

// final demo pass: receipt photos on expenses again. a real landlord picks one in Add Expense, the expense is
// created first, then the photo goes up (sign, the native PUT, then a PATCH with the key), a failed upload
// says so and Retry works, an empty file never goes up, a no to the library says why, and the demo stays local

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
const picked = { uri: 'file:///receipt.jpg', mimeType: 'image/jpeg', width: 3000, height: 4000 };
let server;
let timeline;
let file_size;
let failing_puts;
let alerts;

// lets the requests and timers finish
async function settle(rounds) {
  for (let index = 0; index < (rounds || 8); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

// opens Add Expense for a real landlord and fills in an amount and a property
async function openFormAs(user_id) {
  await signInAs(server, user_id);
  forgetNavigationState();
  render(<App />);
  await settle(14);
  act(() => navigation_ref.navigate('Expenses'));
  await settle();
  fireEvent.press(screen.getByText('Add Expense'));
  await settle();
  fireEvent.changeText(screen.getByLabelText('e.g. 45.00, dollars'), '42.37');
  fireEvent.press(screen.getAllByText('48 Cedar Ave').at(-1));
}

// the server's copy of the expense the test just added
function savedExpense() {
  return server.state.expenses.find((expense) => expense.amountCents === 4237);
}

beforeEach(async () => {
  await AsyncStorage.clear();
  forgetNavigationState();
  setActiveScheme('light');
  jest.clearAllMocks();
  server = seededApi();
  timeline = [];
  file_size = 61234;
  failing_puts = 0;
  alerts = [];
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
    size: file_size,
  }));
  // the PUT goes through the native upload, never fetch, so it's logged here
  FileSystem.createUploadTask.mockImplementation((url, file_uri) => ({
    uploadAsync: async () => {
      timeline.push('PUT ' + file_uri);
      if (failing_puts > 0) {
        failing_puts--;
        return { status: 500, body: '', headers: {} };
      }
      return { status: 200, body: '', headers: {} };
    },
  }));
  // every API call in the order it went out, after the fake server is installed
  const fake_fetch = global.fetch;
  global.fetch = async (url, options) => {
    const path = String(url)
      .replace(/^https?:\/\/[^/]+/, '')
      .split('?')[0];
    if (/^\/(expenses|uploads)/.test(path)) {
      timeline.push((options && options.method ? options.method : 'GET') + ' ' + path);
    }
    return fake_fetch(url, options);
  };
  // alerts are kept so a test can tap Retry
  jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
    alerts.push({ title, message, buttons: buttons || [] });
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  uninstallFakeApi();
});

test('the pure pieces: one receipt in real mode, keys stay, phone photos go up, receipt words', () => {
  expect(maxReceipts(true)).toBe(1);
  expect(maxReceipts(false)).toBe(Infinity);
  expect(receiptPlan([])).toEqual({ receipt_key: null, local_uri: null });
  expect(receiptPlan(['attachments/u/1.jpg'])).toEqual({
    receipt_key: 'attachments/u/1.jpg',
    local_uri: null,
  });
  expect(receiptPlan(['file:///r.jpg'])).toEqual({ receipt_key: null, local_uri: 'file:///r.jpg' });
  expect(receiptDeniedMessage('camera', true)).toMatch(/photo of the receipt/);
  expect(receiptDeniedMessage('library', false)).toMatch(/Settings/);
});

describe('a real landlord', () => {
  test('creates the expense, then signs, PUTs, and PATCHes the key, and the photo shows', async () => {
    await openFormAs('owner-taylor');
    fireEvent.press(screen.getByText('Choose from library'));
    await settle();
    // one receipt in real mode, so the picker buttons step aside once it's there
    expect(screen.getByLabelText('Remove receipt')).toBeTruthy();
    expect(screen.queryByText('Choose from library')).toBeNull();
    fireEvent.press(screen.getByText('Save'));
    await settle(12);

    expect(timeline.slice(0, 5)).toEqual([
      'GET /expenses',
      'POST /expenses',
      'POST /uploads/sign',
      'PUT file:///receipt.jpg#small',
      'PATCH /expenses/' + savedExpense().id,
    ]);
    // then the list asks for a link to draw the uploaded receipt
    expect(timeline).toContain('GET /uploads/url');
    expect(savedExpense().receiptKey).toMatch(/^attachments\/owner-taylor\//);
    expect(alerts).toHaveLength(0);
  });

  test('a failed upload keeps the expense, says so, and Retry puts the photo on it', async () => {
    await openFormAs('owner-taylor');
    fireEvent.press(screen.getByText('Choose from library'));
    await settle();
    // uploadPhoto signs again once on its own, so two failed PUTs make the whole upload fail
    failing_puts = 2;
    fireEvent.press(screen.getByText('Save'));
    await settle(12);

    expect(savedExpense()).toBeTruthy();
    expect(savedExpense().receiptKey).toBeNull();
    const alert = alerts.find((item) => item.title === "The receipt photo didn't upload");
    expect(alert.message).toMatch(/The expense itself is saved/);
    const retry = alert.buttons.find((button) => button.text === 'Retry');
    await act(async () => {
      retry.onPress();
    });
    await settle(12);
    expect(savedExpense().receiptKey).toMatch(/^attachments\/owner-taylor\//);
  });

  test('an empty file never goes up', async () => {
    file_size = 0;
    await openFormAs('owner-taylor');
    fireEvent.press(screen.getByText('Choose from library'));
    await settle();
    fireEvent.press(screen.getByText('Save'));
    await settle(12);

    expect(savedExpense()).toBeTruthy();
    expect(timeline).not.toContain('POST /uploads/sign');
    expect(timeline.some((line) => line.startsWith('PUT'))).toBe(false);
    expect(alerts.some((item) => item.title === "The receipt photo didn't upload")).toBe(true);
  });

  test('a no to the photo library says why, inline, with Open Settings when it will not ask again', async () => {
    ImagePicker.requestMediaLibraryPermissionsAsync.mockResolvedValue({
      granted: false,
      canAskAgain: false,
    });
    await openFormAs('owner-taylor');
    fireEvent.press(screen.getByText('Choose from library'));
    await settle();
    expect(screen.getByTestId('receipt-permission-notice')).toBeTruthy();
    expect(screen.getByText(/attach a receipt you already took/)).toBeTruthy();
    expect(screen.getByText('Open Settings')).toBeTruthy();
    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  });
});

test('the demo keeps its receipts on the phone and sends nothing', async () => {
  forgetNavigationState();
  render(<App />);
  await settle();
  fireEvent.press(await screen.findByText('Try the Demo'));
  await settle();
  fireEvent.press(screen.getByLabelText('Demo as Landlord'));
  await settle();
  act(() => navigation_ref.navigate('Expenses'));
  await settle();
  fireEvent.press(screen.getByText('Add Expense'));
  await settle();
  fireEvent.press(screen.getByText('Choose from library'));
  await settle();
  // the demo can hold more than one, so the buttons stay
  expect(screen.getByLabelText('Remove receipt')).toBeTruthy();
  expect(screen.getByText('Choose from library')).toBeTruthy();
  expect(timeline).toEqual([]);
  expect(FileSystem.createUploadTask).not.toHaveBeenCalled();
});
