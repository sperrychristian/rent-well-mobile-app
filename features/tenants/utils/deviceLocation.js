// assignment 14: the phone's location, through expo-location, for pinning a property on the map
// every call here hands back a plain result instead of throwing, so a screen never crashes on a denied
// permission, a phone with Location Services off, or an address the geocoder can't find
import * as Location from 'expo-location';
import { whileSystemDialog } from '../../../util/appLock';
import { coordinatesOf, formatAddress } from './propertyLocation';

// how long I wait for a GPS fix or the geocoder before giving up, so the button never spins forever
const location_timeout_ms = 15000;

// gives up after ms so a slow GPS never leaves the button spinning
function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export const location_messages = {
  denied:
    'Rent Well uses your location only to pin this property on your map while you are standing at it. ' +
    'You can type the address instead and save as usual.',
  denied_settings:
    'Location is off for Rent Well. To use it here, turn it on in Settings. ' +
    'You can still type the address and save as usual.',
  services_off:
    'Location Services are off on this phone. Turn them on in Settings, or type the address instead.',
  no_fix: "Couldn't get your location right now. Type the address instead, or try again outside.",
  not_found:
    "Couldn't find that address on the map. You can still save it, the property just won't show on the map.",
};

// asks for foreground location right before it's used (never background), then gets one fix
// result: { status: 'ok', coordinates } | { status: 'denied', can_ask_again, message } | { status: 'error', message }
export async function currentCoordinates() {
  let permission;
  try {
    // the system dialog sends the app to the background on Android, so the lock waits it out
    permission = await whileSystemDialog(() => Location.requestForegroundPermissionsAsync());
  } catch (error) {
    console.log('Could not ask for location', error.message);
    return { status: 'error', message: location_messages.no_fix };
  }
  if (!permission || !permission.granted) {
    const can_ask_again = !permission || permission.canAskAgain !== false;
    return {
      status: 'denied',
      can_ask_again: can_ask_again,
      message: can_ask_again ? location_messages.denied : location_messages.denied_settings,
    };
  }
  try {
    const services_on = await Location.hasServicesEnabledAsync();
    if (!services_on) {
      return { status: 'error', message: location_messages.services_off };
    }
  } catch {
    // some phones can't answer this, getting the position below still tells us
  }
  try {
    const position = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      location_timeout_ms,
    );
    const coordinates = coordinatesOf(position && position.coords);
    if (coordinates) {
      return { status: 'ok', coordinates: coordinates };
    }
  } catch (error) {
    console.log('No current position', error.message);
  }
  // indoors the fresh fix can fail, the last one the phone knows is close enough for a property
  try {
    const last = await Location.getLastKnownPositionAsync();
    const coordinates = coordinatesOf(last && last.coords);
    if (coordinates) {
      return { status: 'ok', coordinates: coordinates };
    }
  } catch (error) {
    console.log('No last known position', error.message);
  }
  return { status: 'error', message: location_messages.no_fix };
}

// the address at a spot, '' when the geocoder has nothing or can't be reached (no signal, the demo offline)
export async function addressAt(coordinates) {
  try {
    const places = await withTimeout(
      Location.reverseGeocodeAsync(coordinates),
      location_timeout_ms,
    );
    return places && places.length > 0 ? formatAddress(places[0]) : '';
  } catch (error) {
    console.log('Could not look up the address', error.message);
    return '';
  }
}

// the typed address on the map, the fallback when there's no GPS fix or permission
// it takes the first result that's a real place, since a short address can match a few spots and the first
// is the geocoder's best guess. The owner can check the pin on Property Overview and fix it if it's wrong
// gives back { latitude, longitude } or null, never throws
export async function coordinatesForAddress(address) {
  const text = (address || '').trim();
  if (text === '') {
    return null;
  }
  try {
    const results = await withTimeout(Location.geocodeAsync(text), location_timeout_ms);
    for (const result of results || []) {
      const coordinates = coordinatesOf(result);
      if (coordinates) {
        return coordinates;
      }
    }
  } catch (error) {
    console.log('Could not find the address', error.message);
  }
  return null;
}

// for the "you are here" dot on the maps: true only when location was already allowed, this never asks
export async function locationAlreadyAllowed() {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    return !!(permission && permission.granted);
  } catch {
    return false;
  }
}
