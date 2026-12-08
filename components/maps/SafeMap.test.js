import { Linking, Platform } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import SafeMap, { canShowNativeMap, googleMapsKey, mapsUrlFor, coordinateText } from './SafeMap';

// milestone 3 device fixes: the Android APK crashed on the maps because it has no Google Maps key

// the app config the test can change: no key unless a test puts one in
const mock_config = { value: { android: {} } };
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    get expoConfig() {
      return mock_config.value;
    },
  },
}));

const places = [
  {
    id: 'p1',
    label: 'Aspen Court',
    address: '155 E 400 N, Logan, UT 84321',
    coordinate: { latitude: 41.7377, longitude: -111.8303 },
  },
];

const original_os = Platform.OS;

// runs a test as if on another platform, then puts it back
function onPlatform(os) {
  Platform.OS = os;
}

afterEach(() => {
  Platform.OS = original_os;
  mock_config.value = { android: {} };
  jest.restoreAllMocks();
});

// a map child that throws while it renders, like a native view that blew up
function Broken() {
  throw new Error('map view failed');
}

describe('when the real map is allowed', () => {
  test('the key comes from android.config.googleMaps.apiKey, blank means none', () => {
    expect(
      googleMapsKey({ expoConfig: { android: { config: { googleMaps: { apiKey: 'k' } } } } }),
    ).toBe('k');
    expect(
      googleMapsKey({ expoConfig: { android: { config: { googleMaps: { apiKey: ' ' } } } } }),
    ).toBe(null);
    expect(googleMapsKey({ expoConfig: {} })).toBe(null);
    expect(googleMapsKey(null)).toBe(null);
  });

  test('iOS always, Android only with a key', () => {
    expect(canShowNativeMap('ios', null)).toBe(true);
    expect(canShowNativeMap('android', null)).toBe(false);
    expect(canShowNativeMap('android', 'key')).toBe(true);
  });

  test('the maps links and the coordinate text', () => {
    const spot = { latitude: 41.7377, longitude: -111.8303 };
    expect(mapsUrlFor('android', spot, 'Aspen Court')).toBe(
      'geo:41.7377,-111.8303?q=41.7377,-111.8303(Aspen%20Court)',
    );
    expect(mapsUrlFor('ios', spot, 'Aspen Court')).toBe(
      'https://maps.apple.com/?ll=41.7377,-111.8303&q=Aspen%20Court',
    );
    expect(coordinateText(spot)).toBe('41.73770, -111.83030');
  });
});

describe('SafeMap', () => {
  test('Android without a key shows the list, never the map', () => {
    onPlatform('android');
    render(<SafeMap places={places} testID="the-map" style={{ flex: 1 }} />);
    expect(screen.queryByTestId('the-map')).toBeNull();
    expect(screen.getByTestId('map-fallback')).toBeTruthy();
    expect(screen.getByText('Aspen Court')).toBeTruthy();
    expect(screen.getByText('155 E 400 N, Logan, UT 84321')).toBeTruthy();
    expect(screen.getByText('41.73770, -111.83030')).toBeTruthy();
  });

  test('Android with a key shows the map', () => {
    onPlatform('android');
    mock_config.value = { android: { config: { googleMaps: { apiKey: 'real-key' } } } };
    render(<SafeMap places={places} testID="the-map" />);
    expect(screen.getByTestId('the-map')).toBeTruthy();
    expect(screen.queryByTestId('map-fallback')).toBeNull();
  });

  test('iOS shows the map', () => {
    onPlatform('ios');
    render(<SafeMap places={places} testID="the-map" />);
    expect(screen.getByTestId('the-map')).toBeTruthy();
  });

  test('a map that throws shows the list with Retry instead of crashing', () => {
    onPlatform('ios');
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
    render(
      <SafeMap places={places} testID="the-map">
        <Broken />
      </SafeMap>,
    );
    expect(screen.getByTestId('map-fallback')).toBeTruthy();
    expect(screen.getByText(/The map had a problem loading/)).toBeTruthy();
    expect(screen.getByLabelText('Retry')).toBeTruthy();
  });

  test('Open in Maps opens the geo: link on Android', async () => {
    onPlatform('android');
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    render(<SafeMap places={places} />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Open Aspen Court in Maps'));
    });
    expect(open).toHaveBeenCalledWith('geo:41.7377,-111.8303?q=41.7377,-111.8303(Aspen%20Court)');
  });

  test('a phone with no maps app gets a message, not a crash', async () => {
    onPlatform('android');
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no app'));
    render(<SafeMap places={places} />);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Open Aspen Court in Maps'));
    });
    expect(screen.getByText("Couldn't open a maps app on this phone.")).toBeTruthy();
  });

  test('Open Property calls back with the place, and no places says so', () => {
    onPlatform('android');
    const opened = jest.fn();
    const { rerender } = render(<SafeMap places={places} onOpenPlace={opened} />);
    fireEvent.press(screen.getByLabelText('Open Aspen Court'));
    expect(opened).toHaveBeenCalledWith(places[0]);
    rerender(<SafeMap places={[]} />);
    expect(screen.getByText('No properties have a location yet.')).toBeTruthy();
  });
});
