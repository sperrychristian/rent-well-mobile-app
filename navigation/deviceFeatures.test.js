import { Alert, Platform } from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import App, { forgetNavigationState } from '../App';
import { navigation_ref } from '../util/navigationRef';
import { setActiveScheme } from '../constants/theme';
import { seededApi, uninstallFakeApi, signInAs } from '../scripts/testing/fakeApi';

// assignment 14 on the real App: the Properties Map and the property form's location, in the demo (offline,
// no request at all) and in real mode against the fake rent-well-api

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

jest.setTimeout(40000);

async function settle(rounds) {
  for (let index = 0; index < (rounds || 6); index++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

async function go(route_name, params) {
  act(() => navigation_ref.navigate(route_name, params));
  await settle();
}

async function press(element) {
  fireEvent.press(element);
  await settle();
}

function focusedRoute() {
  return navigation_ref.getCurrentRoute().name;
}

async function startDemoLandlord() {
  forgetNavigationState();
  render(<App />);
  await settle();
  await press(await screen.findByText('Try the Demo'));
  await press(screen.getByLabelText('Demo as Landlord'));
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  setActiveScheme('light');
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  Location.requestForegroundPermissionsAsync.mockResolvedValue({
    granted: true,
    canAskAgain: true,
  });
  Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: false, canAskAgain: true });
  Location.hasServicesEnabledAsync.mockResolvedValue(true);
  Location.getCurrentPositionAsync.mockResolvedValue({
    coords: { latitude: 39.81, longitude: -89.62 },
  });
  Location.reverseGeocodeAsync.mockResolvedValue([
    { streetNumber: '5', street: 'Elm St', city: 'Springfield', region: 'IL' },
  ]);
  Location.geocodeAsync.mockResolvedValue([]);
});

afterEach(() => {
  uninstallFakeApi();
});

describe('the demo, offline', () => {
  test('the map has a pin per seeded property, and a pin opens its property', async () => {
    const fetch_spy = jest.spyOn(global, 'fetch');
    await startDemoLandlord();
    await go('Properties');
    await press(screen.getAllByText('Properties Map')[0]);
    expect(focusedRoute()).toBe('PropertiesMap');
    expect(screen.getByTestId('marker-demo-prop-maple')).toBeTruthy();
    expect(screen.getByTestId('marker-demo-prop-cedar')).toBeTruthy();
    expect(screen.getByTestId('marker-demo-prop-birch')).toBeTruthy();
    // no "you are here" dot, location was never allowed and the map doesn't ask
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    await press(screen.getByTestId('marker-demo-prop-cedar'));
    expect(screen.getByText('48 Cedar Ave, Springfield')).toBeTruthy();
    await press(screen.getByText('Open Property'));
    expect(focusedRoute()).toBe('PropertyDetail');
    expect(navigation_ref.getCurrentRoute().params).toEqual({ propertyId: 'demo-prop-cedar' });
    expect(screen.getByTestId('property-map')).toBeTruthy();
    // milestone 3: the weather card shows the demo forecast, still with no request to Open-Meteo
    expect(screen.getByTestId('weather-card')).toBeTruthy();
    // the demo never touches the network
    expect(fetch_spy).not.toHaveBeenCalled();
    fetch_spy.mockRestore();
  });

  // milestone 3 device fixes: the Android APK has no Google Maps key, so both maps show the list instead
  test('on Android with no Google Maps key both maps are a list with Open in Maps', async () => {
    const original_os = Platform.OS;
    Platform.OS = 'android';
    try {
      await startDemoLandlord();
      await go('PropertiesMap');
      expect(screen.queryByTestId('properties-map')).toBeNull();
      expect(screen.getByTestId('map-fallback')).toBeTruthy();
      expect(screen.getByLabelText('Open 48 Cedar Ave in Maps')).toBeTruthy();
      await press(screen.getByLabelText('Open 48 Cedar Ave'));
      expect(focusedRoute()).toBe('PropertyDetail');
      expect(screen.queryByTestId('property-map')).toBeNull();
      expect(screen.getByTestId('map-fallback')).toBeTruthy();
    } finally {
      Platform.OS = original_os;
    }
  });

  test('a new property pinned with my location shows up on the map', async () => {
    await startDemoLandlord();
    await go('Properties');
    await press(screen.getByText('Add Property'));
    fireEvent.changeText(screen.getByLabelText('Name'), 'Elm House');
    await press(screen.getByText('Use my current location'));
    expect(screen.getByLabelText('Address').props.value).toBe('5 Elm St, Springfield, IL');
    await press(screen.getByText('Save'));
    await go('PropertiesMap');
    expect(screen.getAllByTestId(/^marker-/)).toHaveLength(4);
  });

  test('turning location down still saves the typed address, off the map', async () => {
    Location.requestForegroundPermissionsAsync.mockResolvedValue({
      granted: false,
      canAskAgain: false,
    });
    await startDemoLandlord();
    await go('Properties');
    await press(screen.getByText('Add Property'));
    await press(screen.getByText('Use my current location'));
    expect(screen.getByText(/Location is off for Rent Well/)).toBeTruthy();
    expect(screen.getByText('Open Settings')).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText('Name'), 'Oak House');
    fireEvent.changeText(screen.getByLabelText('Address'), '1 Oak St');
    await press(screen.getByText('Save'));
    expect(screen.getByText('Oak House')).toBeTruthy();
    await go('PropertiesMap');
    expect(screen.getAllByTestId(/^marker-/)).toHaveLength(3);
    expect(screen.getByText(/3 of 4 properties are on the map/)).toBeTruthy();
  });
});

describe('real mode', () => {
  test('the pin is sent to the API and comes back on the map', async () => {
    const api = seededApi();
    await signInAs(api, 'owner-taylor');
    forgetNavigationState();
    render(<App />);
    await settle(12);
    await go('Properties');
    await press(screen.getByText('Add Property'));
    fireEvent.changeText(screen.getByLabelText('Name'), 'Elm House');
    await press(screen.getByText('Use my current location'));
    await press(screen.getByText('Save'));
    const posts = api.callsTo('POST', '/properties');
    expect(posts).toHaveLength(1);
    expect(posts[0].body).toMatchObject({
      name: 'Elm House',
      address: '5 Elm St, Springfield, IL',
      latitude: 39.81,
      longitude: -89.62,
    });
    await go('PropertiesMap');
    // the three seeded ones plus the new one
    expect(screen.getAllByTestId(/^marker-/)).toHaveLength(4);
  });

  test('an account with no properties gets the empty map', async () => {
    const api = seededApi();
    await signInAs(api, 'owner-jamie');
    forgetNavigationState();
    render(<App />);
    await settle(12);
    await go('PropertiesMap');
    expect(screen.getByText('No properties on the map yet')).toBeTruthy();
    expect(screen.queryByTestId('properties-map')).toBeNull();
  });
});
