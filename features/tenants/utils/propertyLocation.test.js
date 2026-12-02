import {
  toCoordinate,
  coordinatesOf,
  propertyCoordinates,
  sameCoordinates,
  coordinateFields,
  coordinateLabel,
  mappableProperties,
  regionFor,
  formatAddress,
  mapCoverageLine,
} from './propertyLocation';

// assignment 14: the pure coordinate rules behind the property form and both maps

describe('reading coordinates', () => {
  test('numbers and number strings are kept, anything else is null', () => {
    expect(toCoordinate(39.79)).toBe(39.79);
    expect(toCoordinate('-89.644060')).toBe(-89.64406);
    expect(toCoordinate(0)).toBe(0);
    expect(toCoordinate(null)).toBeNull();
    expect(toCoordinate(undefined)).toBeNull();
    expect(toCoordinate('')).toBeNull();
    expect(toCoordinate('abc')).toBeNull();
    expect(toCoordinate(Infinity)).toBeNull();
  });

  test('a pair only counts when both are there and on the planet', () => {
    expect(coordinatesOf({ latitude: 39.8, longitude: -89.6 })).toEqual({
      latitude: 39.8,
      longitude: -89.6,
    });
    expect(coordinatesOf({ latitude: '39.8', longitude: '-89.6' })).toEqual({
      latitude: 39.8,
      longitude: -89.6,
    });
    // the equator and the prime meridian are real places, zero is not "missing"
    expect(coordinatesOf({ latitude: 0, longitude: 0 })).toEqual({ latitude: 0, longitude: 0 });
    expect(coordinatesOf({ latitude: 39.8, longitude: null })).toBeNull();
    expect(coordinatesOf({ latitude: null, longitude: null })).toBeNull();
    expect(coordinatesOf({ latitude: 91, longitude: 0 })).toBeNull();
    expect(coordinatesOf({ latitude: 0, longitude: -181 })).toBeNull();
    expect(coordinatesOf(null)).toBeNull();
    expect(coordinatesOf({ name: 'no location' })).toBeNull();
  });

  test('a property always carries both fields, both null when it has no spot', () => {
    expect(propertyCoordinates({ latitude: 1, longitude: 2 })).toEqual({
      latitude: 1,
      longitude: 2,
    });
    expect(propertyCoordinates({ latitude: 1 })).toEqual({ latitude: null, longitude: null });
    expect(propertyCoordinates({})).toEqual({ latitude: null, longitude: null });
  });

  test('two spots match only when both numbers match, and two empties match', () => {
    expect(sameCoordinates({ latitude: 1, longitude: 2 }, { latitude: 1, longitude: 2 })).toBe(
      true,
    );
    expect(sameCoordinates({ latitude: 1, longitude: 2 }, { latitude: 1, longitude: 3 })).toBe(
      false,
    );
    expect(sameCoordinates(null, null)).toBe(true);
    expect(sameCoordinates(null, { latitude: 1, longitude: 2 })).toBe(false);
  });
});

describe('what gets sent', () => {
  test('both numbers rounded to the 6 decimals the server keeps', () => {
    expect(coordinateFields({ latitude: 39.798471234, longitude: -89.644061299 })).toEqual({
      latitude: 39.798471,
      longitude: -89.644061,
    });
  });

  test('no spot sends both as null, which clears them', () => {
    expect(coordinateFields(null)).toEqual({ latitude: null, longitude: null });
    expect(coordinateFields({ latitude: 39.8 })).toEqual({ latitude: null, longitude: null });
  });

  test('the label under the form has 4 decimals', () => {
    expect(coordinateLabel({ latitude: 39.79847, longitude: -89.64406 })).toBe('39.7985, -89.6441');
    expect(coordinateLabel(null)).toBe('');
  });
});

describe('the map', () => {
  const properties = [
    { id: 'a', name: 'A', latitude: 39.8, longitude: -89.6 },
    { id: 'b', name: 'B', latitude: null, longitude: null },
    { id: 'c', name: 'C', latitude: '39.7', longitude: '-89.7' },
  ];

  test('only properties with a spot get a pin', () => {
    const pins = mappableProperties(properties);
    expect(pins.map((pin) => pin.property.id)).toEqual(['a', 'c']);
    expect(pins[1].coordinate).toEqual({ latitude: 39.7, longitude: -89.7 });
    expect(mappableProperties(undefined)).toEqual([]);
  });

  test('the starting region covers every pin with room around them', () => {
    const region = regionFor([
      { latitude: 39.8, longitude: -89.6 },
      { latitude: 39.7, longitude: -89.7 },
    ]);
    expect(region.latitude).toBeCloseTo(39.75);
    expect(region.longitude).toBeCloseTo(-89.65);
    expect(region.latitudeDelta).toBeCloseTo(0.14);
    expect(region.longitudeDelta).toBeCloseTo(0.14);
  });

  test('one pin zooms to a few blocks, no pins has no region', () => {
    expect(regionFor([{ latitude: 39.8, longitude: -89.6 }])).toEqual({
      latitude: 39.8,
      longitude: -89.6,
      latitudeDelta: 0.01,
      longitudeDelta: 0.01,
    });
    expect(regionFor([])).toBeNull();
    expect(regionFor([{ latitude: null, longitude: null }])).toBeNull();
  });

  test('the coverage line only shows when some properties are missing a spot', () => {
    expect(mapCoverageLine(3, 3)).toBe('');
    expect(mapCoverageLine(0, 0)).toBe('');
    expect(mapCoverageLine(3, 2)).toMatch(
      /^2 of 3 properties are on the map\. The other one needs/,
    );
    expect(mapCoverageLine(4, 1)).toMatch(/The other 3 need a location/);
  });
});

describe('the address from a reverse geocode', () => {
  test('number and street, city, then state and zip', () => {
    expect(
      formatAddress({
        streetNumber: '123',
        street: 'Maple St',
        city: 'Springfield',
        region: 'IL',
        postalCode: '62701',
        country: 'United States',
      }),
    ).toBe('123 Maple St, Springfield, IL 62701');
  });

  test('falls back to the place name, then the formatted address, then nothing', () => {
    expect(formatAddress({ name: 'Old State Capitol', city: 'Springfield' })).toBe(
      'Old State Capitol, Springfield',
    );
    expect(formatAddress({ formattedAddress: 'Somewhere, IL' })).toBe('Somewhere, IL');
    expect(formatAddress({})).toBe('');
    expect(formatAddress(null)).toBe('');
  });
});
