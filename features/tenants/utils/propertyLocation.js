// assignment 14: pure helpers for a property's spot on the map, nothing here touches the phone or the network
// the server sends latitude and longitude as numbers (or both null), I still read strings in case a NUMERIC
// column ever comes back as text

// a number we can put on a map, or null for anything else (null, '', 'abc', Infinity)
export function toCoordinate(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

// true when the pair is a real place on Earth
export function validCoordinates(latitude, longitude) {
  return (
    latitude !== null &&
    longitude !== null &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

// { latitude, longitude } for anything that has both (a property, a geocode result, a GPS fix), else null
// both or neither, same rule as the server, so half a pair counts as none
export function coordinatesOf(item) {
  if (!item) {
    return null;
  }
  const latitude = toCoordinate(item.latitude);
  const longitude = toCoordinate(item.longitude);
  if (!validCoordinates(latitude, longitude)) {
    return null;
  }
  return { latitude: latitude, longitude: longitude };
}

// the two fields every app-side property carries: both numbers, or both null
export function propertyCoordinates(item) {
  const coordinates = coordinatesOf(item);
  return coordinates || { latitude: null, longitude: null };
}

// true when two pins are the same spot, or both missing
export function sameCoordinates(a, b) {
  if (!a || !b) {
    return !a && !b;
  }
  return a.latitude === b.latitude && a.longitude === b.longitude;
}

// what goes in the request body: both numbers, or both null to clear them (the server's both-or-neither rule)
// the server keeps 6 decimals (about 10 cm), so I round to that before sending
export function coordinateFields(coordinates) {
  const clean = coordinatesOf(coordinates);
  if (!clean) {
    return { latitude: null, longitude: null };
  }
  return {
    latitude: Math.round(clean.latitude * 1e6) / 1e6,
    longitude: Math.round(clean.longitude * 1e6) / 1e6,
  };
}

// "41.8781, -87.6298", short enough for a helper line under the form
export function coordinateLabel(coordinates) {
  const clean = coordinatesOf(coordinates);
  if (!clean) {
    return '';
  }
  return clean.latitude.toFixed(4) + ', ' + clean.longitude.toFixed(4);
}

// the properties that can go on the map, each with its marker spot
export function mappableProperties(properties) {
  return (properties || [])
    .map((property) => ({ property: property, coordinate: coordinatesOf(property) }))
    .filter((item) => item.coordinate !== null);
}

// how far a single pin zooms in, about a few blocks
const single_delta = 0.01;

// a region that shows every point with some room around the edges, null when there are none
// the map fits itself to the markers once it's ready, this is just where it starts
export function regionFor(points) {
  const coordinates = (points || []).map(coordinatesOf).filter(Boolean);
  if (coordinates.length === 0) {
    return null;
  }
  const latitudes = coordinates.map((point) => point.latitude);
  const longitudes = coordinates.map((point) => point.longitude);
  const min_latitude = Math.min(...latitudes);
  const max_latitude = Math.max(...latitudes);
  const min_longitude = Math.min(...longitudes);
  const max_longitude = Math.max(...longitudes);
  return {
    latitude: (min_latitude + max_latitude) / 2,
    longitude: (min_longitude + max_longitude) / 2,
    latitudeDelta: Math.max((max_latitude - min_latitude) * 1.4, single_delta),
    longitudeDelta: Math.max((max_longitude - min_longitude) * 1.4, single_delta),
  };
}

// turns one expo-location reverse geocode result into an address line like the form's placeholder
// "12 Maple St, Springfield, IL 62701", and '' when there's nothing useful in it
export function formatAddress(place) {
  if (!place) {
    return '';
  }
  const street = [place.streetNumber, place.street].filter(Boolean).join(' ') || place.name || '';
  const region_line = [place.region, place.postalCode].filter(Boolean).join(' ');
  const parts = [street, place.city || place.subregion || '', region_line].filter(
    (part) => part && part.trim() !== '',
  );
  if (parts.length === 0) {
    return place.formattedAddress || '';
  }
  return parts.join(', ').slice(0, 300);
}

// the line over the map when only some properties have a location
// total is every property the owner has and on_map is how many have a valid pin, an empty string means
// nothing to say (all pinned, or no properties at all, where the empty state does the talking instead)
export function mapCoverageLine(total, on_map) {
  if (total === 0 || on_map === total) {
    return '';
  }
  const missing = total - on_map;
  return (
    on_map +
    ' of ' +
    total +
    ' properties are on the map. ' +
    (missing === 1 ? 'The other one needs' : 'The other ' + missing + ' need') +
    ' a location: edit it and tap Use my current location or Find address on map.'
  );
}
