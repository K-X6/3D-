import { describe, expect, it } from 'vitest';
import {
  createMapRepository,
  MapLoadError,
  MapValidationError
} from '../../src/map/mapRepository.js';
import { mapFixtures } from '../../src/data/fixtures/mapFixtures.js';

const validGeoJson = featureCollection([polygonFeature('440000', 'Guangdong')]);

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

  it('returns a valid local-only FeatureCollection unchanged', async () => {
    const fetchImpl = async (url, options) => {
      expect(url).toBe('/maps/local-only/440000.json');
      expect(options.headers).toEqual({ Accept: 'application/json' });
      return response(200, validGeoJson);
    };
    const repository = createMapRepository({ fetchImpl, fixtures: {} });

    const result = await repository.loadScope('440000');

    expect(result).toEqual({
      geoJson: validGeoJson,
      provenance: { mode: 'local-only', source: '/maps/local-only/440000.json' }
    });
    expect(result.geoJson).toBe(validGeoJson);
  });

  it('uses the matching fixture when the local-only map returns 404', async () => {
    const fixture = featureCollection([polygonFeature('110000', 'Beijing')]);
    const repository = createMapRepository({
      fetchImpl: async () => response(404),
      fixtures: { '110000': fixture }
    });

    await expect(repository.loadScope('110000')).resolves.toEqual({
      geoJson: fixture,
      provenance: { mode: 'fixture', source: 'fixture:110000' }
    });
  });

  it('throws MapLoadError for a server error without using a fixture', async () => {
    const repository = createMapRepository({
      fetchImpl: async () => response(500),
      fixtures: { '110000': validGeoJson }
    });

    await expect(repository.loadScope('110000')).rejects.toBeInstanceOf(MapLoadError);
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
      fixtures: {}
    });

    await expect(repository.loadScope('440000')).rejects.toBeInstanceOf(MapValidationError);
  });

  it('throws MapValidationError when a 200 response body is not JSON', async () => {
    const repository = createMapRepository({
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } }),
      fixtures: {}
    });

    await expect(repository.loadScope('440000')).rejects.toBeInstanceOf(MapValidationError);
  });

  it('rethrows AbortError unchanged', async () => {
    const abortError = new DOMException('Aborted', 'AbortError');
    const repository = createMapRepository({
      fetchImpl: async () => { throw abortError; },
      fixtures: { '440000': validGeoJson }
    });

    await expect(repository.loadScope('440000')).rejects.toBe(abortError);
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
