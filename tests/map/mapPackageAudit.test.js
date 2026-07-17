import { describe, expect, it } from 'vitest';
import { auditMapPackage } from '../../src/map/mapPackageAudit.js';
import { createMapManifest } from '../../src/map/mapManifest.js';

describe('map package audit', () => {
  it('reports missing, unpublishable and invalid scopes separately', async () => {
    const manifest = createMapManifest([
      entry('100000', true),
      entry('440000', false),
      entry('440100', true)
    ]);
    const loadGeoJson = async (scope) => {
      if (scope.scopeAdcode === '100000') return validMap(scope.expectedChildAdcodes);
      if (scope.scopeAdcode === '440000') return null;
      return { type: 'FeatureCollection', features: [] };
    };

    const report = await auditMapPackage({ manifest, loadGeoJson });

    expect(report.ok).toBe(false);
    expect(report.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ scopeAdcode: '440000', code: 'missing-file' }),
      expect.objectContaining({ scopeAdcode: '440000', code: 'not-publishable' }),
      expect.objectContaining({ scopeAdcode: '440100', code: 'invalid-map' })
    ]));
  });

  it.each([
    ['a synchronous throw', () => { throw new Error('EACCES'); }],
    ['an asynchronous rejection', () => Promise.reject(new Error('network unavailable'))]
  ])('reports %s from a loader and continues auditing', async (_description, failingLoad) => {
    const manifest = createMapManifest([
      entry('100000', true),
      entry('440000', true),
      entry('440100', true)
    ]);
    const loadGeoJson = (scope) => {
      if (scope.scopeAdcode === '100000') return validMap(scope.expectedChildAdcodes);
      if (scope.scopeAdcode === '440000') return failingLoad();
      return { type: 'FeatureCollection', features: [] };
    };

    const report = await auditMapPackage({ manifest, loadGeoJson });

    expect(report.checkedScopes).toBe(3);
    expect(report.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ scopeAdcode: '440000', code: 'load-failed' }),
      expect.objectContaining({ scopeAdcode: '440000', message: expect.any(String) }),
      expect.objectContaining({ scopeAdcode: '440100', code: 'invalid-map' })
    ]));
  });

  it('rejects a publishable local-only scope with unverified metadata', async () => {
    const manifest = createMapManifest([
      entry('100000', true, {
        path: '/maps/local-only/100000.json',
        mode: 'local-only',
        source: 'unverified-local-file',
        license: 'unverified',
        version: 'test-2026-07-17',
        checksum: 'synthetic:100000'
      })
    ]);

    const report = await auditMapPackage({
      manifest,
      loadGeoJson: async (scope) => validMap(scope.expectedChildAdcodes)
    });

    expect(report.ok).toBe(false);
    expect(report.issues).toContainEqual({
      scopeAdcode: '100000',
      code: 'unapproved-publication'
    });
  });

  it.each(['source', 'license', 'version', 'crs', 'checksum'])(
    'rejects a publishable scope with synthetic %s metadata',
    async (field) => {
      const manifest = createMapManifest([
        entry('100000', true, { [field]: 'synthetic' })
      ]);

      const report = await auditMapPackage({
        manifest,
        loadGeoJson: async (scope) => validMap(scope.expectedChildAdcodes)
      });

      expect(report.ok).toBe(false);
      expect(report.issues).toContainEqual({
        scopeAdcode: '100000',
        code: 'unapproved-publication'
      });
    }
  );
});

function entry(scopeAdcode, publishable, overrides = {}) {
  return {
    scopeAdcode,
    parentAdcode: scopeAdcode === '100000' ? null : '100000',
    level: scopeAdcode === '100000' ? 'country' : 'province',
    path: `/maps/published/${scopeAdcode}.json`,
    expectedChildAdcodes: [`${scopeAdcode}:child`],
    coverage: 'exact',
    version: '2026-07-17',
    crs: 'EPSG:4326',
    source: 'national-boundary-authority',
    license: 'CC-BY-4.0',
    checksum: 'sha256:8cd7f1e0cf9057ca16e904cd0af3f00fbdc4b815b1c4c53c973ee46c0ee714ad',
    publishable,
    mode: 'published',
    ...overrides
  };
}

function validMap(adcodes) {
  return {
    type: 'FeatureCollection',
    features: adcodes.map((adcode, index) => ({
      type: 'Feature',
      properties: { adcode },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [index, 0],
          [index + 0.5, 0],
          [index + 0.5, 0.5],
          [index, 0.5],
          [index, 0]
        ]]
      }
    }))
  };
}
