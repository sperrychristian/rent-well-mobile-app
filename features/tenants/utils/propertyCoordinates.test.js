import { buildDemoView, demoAddProperty, demoUpdateProperty } from './demoTenants';
import { fromApiProperty } from './tenantHelpers';
import { buildSampleTenantData } from '../data/sampleTenants';

// assignment 14: the demo store and the api mapping carry latitude and longitude with the server's rule,
// both or neither, and null clears both

const now = new Date('2026-10-11T18:00:00.000Z');
const makeId = () => 'new-1';

describe('the demo data', () => {
  test('the seeded properties have real spots, so the map works offline', () => {
    const view = buildDemoView(buildSampleTenantData(), [], now);
    expect(view.properties).toHaveLength(3);
    view.properties.forEach((property) => {
      expect(typeof property.latitude).toBe('number');
      expect(typeof property.longitude).toBe('number');
    });
    expect(view.properties[0]).toMatchObject({ latitude: 39.79847, longitude: -89.64406 });
  });

  test('a new property keeps its spot, or has none', () => {
    const data = buildSampleTenantData();
    const pinned = demoAddProperty(
      data,
      { name: 'Oak', address: '1 Oak St', latitude: 39.8, longitude: -89.6 },
      makeId,
    );
    expect(pinned.property).toMatchObject({ latitude: 39.8, longitude: -89.6 });
    const plain = demoAddProperty(data, { name: 'Oak', address: '1 Oak St' }, makeId);
    expect(plain.property).toMatchObject({ latitude: null, longitude: null });
  });

  test('half a pair or a spot off the planet is turned away like the server', () => {
    const data = buildSampleTenantData();
    expect(() =>
      demoAddProperty(data, { name: 'Oak', address: '1 Oak St', latitude: 39.8 }, makeId),
    ).toThrow();
    expect(() =>
      demoUpdateProperty(data, 'demo-prop-maple', { latitude: 39.8, longitude: undefined }),
    ).toThrow();
    expect(() =>
      demoUpdateProperty(data, 'demo-prop-maple', { latitude: 100, longitude: 0 }),
    ).toThrow();
  });

  test('an update moves the pin, and null clears both', () => {
    const data = buildSampleTenantData();
    const moved = demoUpdateProperty(data, 'demo-prop-maple', { latitude: 40, longitude: -90 });
    expect(buildDemoView(moved, [], now).properties[0]).toMatchObject({
      latitude: 40,
      longitude: -90,
    });
    const cleared = demoUpdateProperty(data, 'demo-prop-maple', {
      latitude: null,
      longitude: null,
    });
    expect(buildDemoView(cleared, [], now).properties[0]).toMatchObject({
      latitude: null,
      longitude: null,
    });
    // a rename leaves the pin alone
    const renamed = demoUpdateProperty(data, 'demo-prop-maple', { name: 'Maple House' });
    expect(buildDemoView(renamed, [], now).properties[0]).toMatchObject({
      name: 'Maple House',
      latitude: 39.79847,
    });
  });
});

describe('the api shape', () => {
  test('the server pair maps through, strings included', () => {
    expect(
      fromApiProperty({ id: 'p', name: 'P', address: 'A', latitude: '39.8', longitude: '-89.6' }),
    ).toMatchObject({ latitude: 39.8, longitude: -89.6 });
  });

  test('an older server with no fields, or nulls, means no spot', () => {
    expect(fromApiProperty({ id: 'p', name: 'P', address: 'A' })).toMatchObject({
      latitude: null,
      longitude: null,
    });
    expect(
      fromApiProperty({ id: 'p', name: 'P', address: 'A', latitude: null, longitude: null }),
    ).toMatchObject({ latitude: null, longitude: null });
  });
});
