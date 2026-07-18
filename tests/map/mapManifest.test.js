import { describe, expect, it } from 'vitest';
import {
  assertPublishedMapManifest,
  createMapManifest,
  getPublishedMapRelativePath
} from '../../src/map/mapManifest.js';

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
    [[{ ...rootEntry, parentAdcode: {} }], /parentAdcode/i],
    [[{ ...rootEntry, expectedChildAdcodes: '110000' }], /expectedChildAdcodes/i],
    [[{ ...rootEntry, publishable: 'false' }], /publishable/i]
  ])('rejects invalid entries', (entries, message) => {
    expect(() => createMapManifest(entries)).toThrow(message);
  });

  it.each(['source', 'version', 'crs', 'license', 'checksum'])(
    'rejects a publishable entry with blank %s',
    (field) => {
      expect(() => createMapManifest([{
        ...rootEntry,
        coverage: 'exact',
        publishable: true,
        [field]: '  '
      }])).toThrow(new RegExp(field, 'i'));
    }
  );

  it.each([
    ['is not publishable', { publishable: false }, /not publishable/i],
    ['does not use published mode', { mode: 'fixture' }, /published mode/i],
    ['does not use a published map path', { path: '/maps/local-only/100000.json' }, /published map path/i],
    ['contains placeholder provenance', { license: 'unverified' }, /placeholder provenance.*license/i],
    ['contains a parent segment', { path: '/maps/published/../100000.json' }, /non-normalized published map path/i],
    ['contains a traversal segment', { path: '/maps/published/../../assets/100000.json' }, /non-normalized published map path/i],
    ['contains a backslash', { path: '/maps/published/province\\100000.json' }, /non-normalized published map path/i],
    ['contains an encoded traversal segment', { path: '/maps/published/%2e%2e/assets/100000.json' }, /non-normalized published map path/i],
    ['contains an encoded slash', { path: '/maps/published/province%2f100000.json' }, /non-normalized published map path/i],
    ['contains a malformed encoded segment', { path: '/maps/published/%E0%A4%A/100000.json' }, /non-normalized published map path/i]
  ])('rejects a production manifest scope that %s', (_description, overrides, message) => {
    const manifest = createMapManifest([{
      ...rootEntry,
      path: '/maps/published/100000.json',
      coverage: 'exact',
      version: '2026-07-18',
      source: 'national-boundary-authority',
      license: 'CC-BY-4.0',
      checksum: 'sha256:reviewed',
      publishable: true,
      mode: 'published',
      ...overrides
    }]);

    expect(() => assertPublishedMapManifest(manifest)).toThrow(message);
  });

  it('returns a normalized relative published map path for nested packages', () => {
    expect(getPublishedMapRelativePath(publishedEntry({
      path: '/maps/published/guangdong/440000.json'
    }))).toBe('published/guangdong/440000.json');
  });

  it('allows published package segment names that only start with dots', () => {
    expect(getPublishedMapRelativePath(publishedEntry({
      path: '/maps/published/..archive/100000.json'
    }))).toBe('published/..archive/100000.json');
  });
});

function publishedEntry(overrides = {}) {
  return {
    ...rootEntry,
    path: '/maps/published/100000.json',
    coverage: 'exact',
    version: '2026-07-18',
    source: 'national-boundary-authority',
    license: 'CC-BY-4.0',
    checksum: 'sha256:reviewed',
    publishable: true,
    mode: 'published',
    ...overrides
  };
}
