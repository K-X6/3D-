import { describe, expect, it } from 'vitest';
import { createMapManifest } from '../../src/map/mapManifest.js';

const rootEntry = {
  scopeAdcode: '100000',
  parentAdcode: null,
  level: 'country',
  path: '/maps/local-only/100000.json',
  expectedChildAdcodes: ['110000', '440000'],
  coverage: 'subset',
  version: '2026-07-17',
  crs: 'EPSG:4326',
  source: 'synthetic-test-geometry',
  license: 'test-only',
  checksum: 'fixture:100000',
  publishable: false,
  mode: 'fixture'
};

describe('map manifest', () => {
  it('normalizes codes and returns immutable scope entries', () => {
    const manifest = createMapManifest([rootEntry]);
    const scope = manifest.getScope(100000);

    expect(scope.scopeAdcode).toBe('100000');
    expect(scope.expectedChildAdcodes).toEqual(['110000', '440000']);
    expect(Object.isFrozen(scope)).toBe(true);
    expect(Object.isFrozen(scope.expectedChildAdcodes)).toBe(true);
  });

  it.each([
    [[rootEntry, rootEntry], /duplicate scope/i],
    [[{ ...rootEntry, expectedChildAdcodes: ['110000', '110000'] }], /duplicate child/i],
    [[{ ...rootEntry, publishable: true, coverage: 'subset' }], /exact coverage/i],
    [[{ ...rootEntry, publishable: true, coverage: 'exact', license: '' }], /license/i],
    [[{ ...rootEntry, publishable: true, coverage: 'exact', checksum: '' }], /checksum/i]
  ])('rejects invalid entries', (entries, message) => {
    expect(() => createMapManifest(entries)).toThrow(message);
  });
});
