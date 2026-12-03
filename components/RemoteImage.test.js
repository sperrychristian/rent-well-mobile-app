import { render, screen, fireEvent, act } from '@testing-library/react-native';
import RemoteImage from './RemoteImage';

// RemoteImage on its own: a spinner while the link and the image load, the photo once it draws, and a clear
// "didn't load" box with retry when it fails, with the url logged minus its signature
jest.mock('../util/uploads', () => {
  const actual = jest.requireActual('../util/uploads');
  return {
    ...actual,
    getAttachmentUrl: jest.fn(),
    forgetAttachmentUrl: jest.fn(),
  };
});

const uploads = jest.requireMock('../util/uploads');
const signed_url =
  'http://10.0.0.5:4000/uploads/local?key=attachments%2Fa%2Fb.jpg&expires=9&sig=SECRET';
let log_spy;

beforeEach(() => {
  uploads.getAttachmentUrl.mockReset();
  uploads.forgetAttachmentUrl.mockReset();
  log_spy = jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  log_spy.mockRestore();
});

async function renderImage() {
  render(<RemoteImage attachment_key="attachments/a/b.jpg" style={{ width: 120, height: 120 }} />);
  await act(async () => {});
}

test('a spinner shows until the link arrives, then stays over the image until it draws', async () => {
  let resolve_url;
  uploads.getAttachmentUrl.mockReturnValue(new Promise((resolve) => (resolve_url = resolve)));
  render(<RemoteImage attachment_key="attachments/a/b.jpg" />);
  expect(screen.getByTestId('remote-image-loading')).toBeTruthy();
  await act(async () => resolve_url(signed_url));
  const image = screen.getByTestId('remote-image');
  expect(image.props.source).toEqual({ uri: signed_url });
  expect(screen.UNSAFE_getAllByType(require('react-native').ActivityIndicator)).toHaveLength(1);
  fireEvent(image, 'load');
  expect(screen.UNSAFE_queryAllByType(require('react-native').ActivityIndicator)).toHaveLength(0);
});

test('a broken image gets one fresh link, then a clear fallback, and the log has no signature', async () => {
  uploads.getAttachmentUrl.mockResolvedValue(signed_url);
  await renderImage();
  fireEvent(screen.getByTestId('remote-image'), 'error', {
    nativeEvent: { error: 'decode failed' },
  });
  await act(async () => {});
  expect(uploads.forgetAttachmentUrl).toHaveBeenCalledWith('attachments/a/b.jpg');
  expect(uploads.getAttachmentUrl).toHaveBeenCalledTimes(2);
  fireEvent(screen.getByTestId('remote-image'), 'error', {
    nativeEvent: { error: 'decode failed' },
  });
  await act(async () => {});
  expect(screen.getByTestId('remote-image-failed')).toBeTruthy();
  expect(screen.getByText("Photo didn't load")).toBeTruthy();
  expect(screen.getByText('Tap to retry')).toBeTruthy();
  const printed = log_spy.mock.calls.map((call) => call.join(' ')).join('\n');
  expect(printed).toContain('http://10.0.0.5:4000/uploads/local');
  expect(printed).toContain('decode failed');
  expect(printed).not.toContain('SECRET');
});

test('tapping the fallback asks for a new link and shows the photo again', async () => {
  uploads.getAttachmentUrl
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(signed_url);
  await renderImage();
  expect(screen.getByTestId('remote-image-failed')).toBeTruthy();
  fireEvent.press(screen.getByTestId('remote-image-failed'));
  await act(async () => {});
  expect(screen.getByTestId('remote-image').props.source).toEqual({ uri: signed_url });
});
