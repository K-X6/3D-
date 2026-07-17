import { describe, expect, it } from 'vitest';
import {
  createMapRepository,
  MapLoadError,
  MapValidationError
} from '../../src/map/mapRepository.js';
import { mapFixtures } from '../../src/data/fixtures/mapFixtures.js';
import { mapManifestFixture } from '../../src/data/fixtures/mapManifestFixture.js';
import { createMapManifest } from '../../src/map/mapManifest.js';

const validGeoJson = featureCollection([polygonFeature('440100', 'Guangzhou')]);

describe('map repository', () => {
  it('provides deterministic synthetic Polygon fixtures for every supported scope', () => {
    expect(Object.keys(mapFixtures).sort()).toEqual([
      '100000',
      '110000',
      '440000',
      '440100',
      '460000',
      '710000',
      '810000'
    ]);
    expect(mapFixtures['100000'].features.map((feature) => feature.properties.adcode)).toEqual([
      '440000', '110000', '460000', '810000', '820000', '710000'
    ]);
    expect(mapFixtures['460000'].features.map((feature) => feature.properties.adcode)).toEqual([
      '460100', '460200', '469005'
    ]);

    for (const geoJson of Object.values(mapFixtures)) {
      for (const feature of geoJson.features) {
        expect(feature.geometry.type).toBe('Polygon');
        expect(feature.properties).toEqual(expect.objectContaining({
          adcode: expect.any(String),
          name: expect.any(String),
          center: expect.any(Array)
        }));
        const ring = feature.geometry.coordinates[0];
        expect(ring[0]).toEqual(ring.at(-1));
      }
    }
  });

  it('preserves the fixture manifest mode for a successfully fetched map', async () => {
    const fetchImpl = async (url, options) => {
      expect(url).toBe('/maps/local-only/440000.json');
      expect(options.headers).toEqual({ Accept: 'application/json' });
      return response(200, validGeoJson);
    };
    const repository = createMapRepository({
      fetchImpl,
      fixtures: {},
      manifest: mapManifestFixture
    });

    const result = await repository.loadScope('440000');

    expect(result).toEqual({
      geoJson: validGeoJson,
      provenance: {
        mode: 'fixture',
        source: '/maps/local-only/440000.json',
        version: 'fixture-2026-07-17',
        crs: 'EPSG:4326',
        license: 'test-only',
        publishable: false
      }
    });
    expect(result.geoJson).toBe(validGeoJson);
  });

  it('preserves published provenance for a successfully fetched reviewed map', async () => {
    const manifest = createMapManifest([publishedScopeEntry(['440100'])]);
    const repository = createMapRepository({
      manifest,
      fetchImpl: async () => response(200, validGeoJson)
    });

    await expect(repository.loadScope('100000')).resolves.toEqual({
      geoJson: validGeoJson,
      provenance: {
        mode: 'published',
        source: '/maps/published/100000.json',
        version: '2026-07-18',
        crs: 'EPSG:4326',
        license: 'CC-BY-4.0',
        publishable: true
      }
    });
  });

  it.each([
    ['is not publishable', { publishable: false }, /not publishable/i],
    ['does not use published mode', { mode: 'fixture' }, /published mode/i],
    ['does not use a published map path', { path: '/maps/local-only/100000.json' }, /published map path/i],
    ['contains placeholder provenance', { source: 'synthetic-test-geometry' }, /placeholder provenance.*source/i]
  ])('rejects a production scope that %s before requesting the network', async (_description, overrides, message) => {
    let fetchCalls = 0;
    const repository = createMapRepository({
      manifest: createMapManifest([publishedScopeEntry(['440100'], overrides)]),
      requirePublishedScopes: true,
      fetchImpl: async () => {
        fetchCalls += 1;
        return response(200, validGeoJson);
      }
    });

    await expect(repository.loadScope('100000')).rejects.toThrow(message);
    expect(fetchCalls).toBe(0);
  });

  it('uses the matching fixture when the local-only map returns 404', async () => {
    const fixture = featureCollection([polygonFeature('110101', 'Dongcheng')]);
    const repository = createMapRepository({
      fetchImpl: async () => response(404),
      fixtures: { '110000': fixture },
      manifest: mapManifestFixture,
      allowFixtureFallback: true
    });

    await expect(repository.loadScope('110000')).resolves.toEqual({
      geoJson: fixture,
      provenance: {
        mode: 'fixture',
        source: 'fixture:110000',
        version: 'fixture-2026-07-17',
        crs: 'EPSG:4326',
        license: 'test-only',
        publishable: false
      }
    });
  });

  it('throws MapLoadError for a server error without using a fixture', async () => {
    const repository = createMapRepository({
      fetchImpl: async () => response(500),
      fixtures: { '110000': validGeoJson },
      manifest: mapManifestFixture
    });

    await expect(repository.loadScope('110000')).rejects.toBeInstanceOf(MapLoadError);
  });

  it('requires a manifest before loading a scope', async () => {
    const repository = createMapRepository({
      fetchImpl: async () => response(200, validGeoJson),
      fixtures: {}
    });

    await expect(repository.loadScope('440000')).rejects.toThrow('Map manifest is required');
  });

  it.each([
    ['has no features', featureCollection([])],
    ['uses an unsupported geometry type', featureCollection([{ ...polygonFeature('440000', 'Guangdong'), geometry: { type: 'Point', coordinates: [113.2, 23.1] } }])],
    ['is missing a feature adcode', featureCollection([{ ...polygonFeature('440000', 'Guangdong'), properties: { name: 'Guangdong' } }])],
    ['contains a position without latitude', featureCollection([polygonFeatureWithCoordinates([
      [[113], [114, 23], [114, 24], [113, 24], [113]]
    ])])],
    ['contains a non-finite position', featureCollection([polygonFeatureWithCoordinates([
      [[113, null], [114, 23], [114, 24], [113, 24], [113, null]]
    ])])],
    ['contains an unclosed polygon ring', featureCollection([polygonFeatureWithCoordinates([
      [[113, 23], [114, 23], [114, 24], [113, 24]]
    ])])]
  ])('throws MapValidationError when the GeoJSON %s', async (_description, geoJson) => {
    const repository = createMapRepository({
      fetchImpl: async () => response(200, geoJson),
      fixtures: {},
      manifest: mapManifestFixture
    });

    await expect(repository.loadScope('440000')).rejects.toBeInstanceOf(MapValidationError);
  });

  it('throws MapValidationError when a 200 response body is not JSON', async () => {
    const repository = createMapRepository({
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } }),
      fixtures: {},
      manifest: mapManifestFixture
    });

    await expect(repository.loadScope('440000')).rejects.toBeInstanceOf(MapValidationError);
  });

  it('rethrows AbortError unchanged', async () => {
    const abortError = new DOMException('Aborted', 'AbortError');
    const repository = createMapRepository({
      fetchImpl: async () => { throw abortError; },
      fixtures: { '440000': validGeoJson },
      manifest: mapManifestFixture
    });

    await expect(repository.loadScope('440000')).rejects.toBe(abortError);
  });

  it('rejects a map that omits a manifest child', async () => {
    const manifest = createMapManifest([scopeEntry(['440000', '110000'])]);
    const repository = createMapRepository({
      manifest,
      fetchImpl: async () => response(200, featureCollection([polygonFeature('440000', 'Guangdong')]))
    });

    await expect(repository.loadScope('100000')).rejects.toThrow(/missing child.*110000/i);
  });

  it('rejects duplicate feature adcodes', async () => {
    const manifest = createMapManifest([scopeEntry(['440000'])]);
    const repository = createMapRepository({
      manifest,
      fetchImpl: async () => response(200, featureCollection([
        polygonFeature('440000', 'Guangdong'),
        polygonFeature('440000', 'Duplicate')
      ]))
    });

    await expect(repository.loadScope('100000')).rejects.toThrow(/duplicate/i);
  });

  it('rejects unexpected feature adcodes for exact coverage', async () => {
    const manifest = createMapManifest([scopeEntry(['440000'])]);
    const repository = createMapRepository({
      manifest,
      fetchImpl: async () => response(200, featureCollection([
        polygonFeature('440000', 'Guangdong'),
        polygonFeature('110000', 'Unexpected')
      ]))
    });

    await expect(repository.loadScope('100000')).rejects.toThrow(/unexpected child.*110000/i);
  });
});

function response(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body
  };
}

function featureCollection(features) {
  return { type: 'FeatureCollection', features };
}

function polygonFeature(adcode, name) {
  return {
    type: 'Feature',
    properties: { adcode, name, center: [113.2, 23.1] },
    geometry: {
      type: 'Polygon',
      coordinates: [[[113, 23], [114, 23], [114, 24], [113, 24], [113, 23]]]
    }
  };
}

function polygonFeatureWithCoordinates(coordinates) {
  return {
    ...polygonFeature('440000', 'Guangdong'),
    geometry: { type: 'Polygon', coordinates }
  };
}

function scopeEntry(expectedChildAdcodes) {
  return {
    scopeAdcode: '100000',
    parentAdcode: null,
    level: 'country',
    path: '/maps/local-only/100000.json',
    expectedChildAdcodes,
    coverage: 'exact',
    version: 'test-2026-07-17',
    crs: 'EPSG:4326',
    source: 'synthetic-test-geometry',
    license: 'test-only',
    checksum: 'test:100000',
    publishable: false,
    mode: 'fixture'
  };
}

function publishedScopeEntry(expectedChildAdcodes, overrides = {}) {
  return {
    ...scopeEntry(expectedChildAdcodes),
    path: '/maps/published/100000.json',
    version: '2026-07-18',
    source: 'national-boundary-authority',
    license: 'CC-BY-4.0',
    checksum: 'sha256:reviewed',
    publishable: true,
    mode: 'published',
    ...overrides
  };
}
