import * as Location from 'expo-location';
import {
  currentCoordinates,
  addressAt,
  coordinatesForAddress,
  locationAlreadyAllowed,
  location_messages,
} from './deviceLocation';

// assignment 14: the location calls never throw, every path hands back something a screen can show
// expo-location is the stand-in from jest.setup.js, each test sets how the phone answers

beforeEach(() => {
  jest.clearAllMocks();
  Location.requestForegroundPermissionsAsync.mockResolvedValue({
    granted: true,
    canAskAgain: true,
  });
  Location.hasServicesEnabledAsync.mockResolvedValue(true);
  Location.getCurrentPositionAsync.mockResolvedValue({
    coords: { latitude: 39.79847, longitude: -89.64406 },
  });
  Location.getLastKnownPositionAsync.mockResolvedValue(null);
  Location.reverseGeocodeAsync.mockResolvedValue([]);
  Location.geocodeAsync.mockResolvedValue([]);
});

describe('the current location', () => {
  test('asks for foreground permission first, then gives back the spot', async () => {
    const result = await currentCoordinates();
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      status: 'ok',
      coordinates: { latitude: 39.79847, longitude: -89.64406 },
    });
  });

  test('a no explains why, and never asks for the position', async () => {
    Location.requestForegroundPermissionsAsync.mockResolvedValue({
      granted: false,
      canAskAgain: true,
    });
    const result = await currentCoordinates();
    expect(result).toEqual({
      status: 'denied',
      can_ask_again: true,
      message: location_messages.denied,
    });
    expect(Location.getCurrentPositionAsync).not.toHaveBeenCalled();
  });

  test('a no the phone will not ask again points to Settings', async () => {
    Location.requestForegroundPermissionsAsync.mockResolvedValue({
      granted: false,
      canAskAgain: false,
    });
    const result = await currentCoordinates();
    expect(result.status).toBe('denied');
    expect(result.can_ask_again).toBe(false);
    expect(result.message).toBe(location_messages.denied_settings);
    expect(result.message).toMatch(/Settings/);
  });

  test('Location Services off says so instead of spinning', async () => {
    Location.hasServicesEnabledAsync.mockResolvedValue(false);
    expect(await currentCoordinates()).toEqual({
      status: 'error',
      message: location_messages.services_off,
    });
  });

  test('no fresh fix falls back to the last known spot', async () => {
    Location.getCurrentPositionAsync.mockRejectedValue(new Error('indoors'));
    Location.getLastKnownPositionAsync.mockResolvedValue({
      coords: { latitude: 39.78, longitude: -89.65 },
    });
    expect(await currentCoordinates()).toEqual({
      status: 'ok',
      coordinates: { latitude: 39.78, longitude: -89.65 },
    });
  });

  test('no fix at all is a plain message, not a crash', async () => {
    Location.getCurrentPositionAsync.mockRejectedValue(new Error('indoors'));
    expect(await currentCoordinates()).toEqual({
      status: 'error',
      message: location_messages.no_fix,
    });
  });

  test('the permission call itself failing is a plain message too', async () => {
    Location.requestForegroundPermissionsAsync.mockRejectedValue(new Error('no module'));
    expect((await currentCoordinates()).status).toBe('error');
  });
});

describe('addresses', () => {
  test('a reverse geocode gives the address line', async () => {
    Location.reverseGeocodeAsync.mockResolvedValue([
      { streetNumber: '9', street: 'Birch Ln', city: 'Springfield', region: 'IL' },
    ]);
    expect(await addressAt({ latitude: 39.8, longitude: -89.6 })).toBe(
      '9 Birch Ln, Springfield, IL',
    );
  });

  test('nothing found or no signal gives an empty address', async () => {
    expect(await addressAt({ latitude: 39.8, longitude: -89.6 })).toBe('');
    Location.reverseGeocodeAsync.mockRejectedValue(new Error('offline'));
    expect(await addressAt({ latitude: 39.8, longitude: -89.6 })).toBe('');
  });

  test('a typed address finds its spot, the first usable result wins', async () => {
    Location.geocodeAsync.mockResolvedValue([
      { latitude: null, longitude: null },
      { latitude: 39.80612, longitude: -89.63587, accuracy: 10 },
    ]);
    expect(await coordinatesForAddress('9 Birch Ln, Springfield')).toEqual({
      latitude: 39.80612,
      longitude: -89.63587,
    });
  });

  test('an address it cannot find, a failure, or a blank box gives null', async () => {
    expect(await coordinatesForAddress('nowhere at all')).toBeNull();
    Location.geocodeAsync.mockRejectedValue(new Error('offline'));
    expect(await coordinatesForAddress('9 Birch Ln')).toBeNull();
    expect(await coordinatesForAddress('   ')).toBeNull();
    // the blank box never reaches the geocoder
    expect(Location.geocodeAsync).toHaveBeenCalledTimes(2);
  });
});

describe('the you-are-here dot', () => {
  test('only when location was already allowed, and it never asks', async () => {
    Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: true });
    expect(await locationAlreadyAllowed()).toBe(true);
    Location.getForegroundPermissionsAsync.mockResolvedValue({ granted: false });
    expect(await locationAlreadyAllowed()).toBe(false);
    Location.getForegroundPermissionsAsync.mockRejectedValue(new Error('no module'));
    expect(await locationAlreadyAllowed()).toBe(false);
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });
});
