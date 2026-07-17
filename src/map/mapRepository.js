import { mapFixtures } from '../data/fixtures/mapFixtures.js';

export class MapLoadError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'MapLoadError';
    this.status = status;
  }
}

export class MapValidationError extends Error {
  constructor(message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'MapValidationError';
  }
}

export function createMapRepository({ fetchImpl = fetch, fixtures = mapFixtures, baseUrl = '/maps/local-only' } = {}) {
  async function loadScope(adcode, { signal } = {}) {
    const scopeAdcode = String(adcode);
    const source = `${baseUrl}/${scopeAdcode}.json`;

    try {
      const response = await fetchImpl(source, {
        headers: { Accept: 'application/json' },
        signal
      });

      if (response.status === 404) {
        const geoJson = fixtures[scopeAdcode];
        if (!geoJson) {
          throw new MapLoadError(`No local-only map or fixture for ${scopeAdcode}`, response.status);
        }
        validateGeoJson(geoJson);
        return { geoJson, provenance: { mode: 'fixture', source: `fixture:${scopeAdcode}` } };
      }

      if (response.status !== 200 || !response.ok) {
        throw new MapLoadError(`Unable to load map for ${scopeAdcode}`, response.status);
      }

      let geoJson;
      try {
        geoJson = await response.json();
      } catch (error) {
        if (isAbortError(error)) {
          throw error;
        }
        throw new MapValidationError(`Map for ${scopeAdcode} is not valid JSON`, error);
      }

      validateGeoJson(geoJson);
      return { geoJson, provenance: { mode: 'local-only', source } };
    } catch (error) {
      if (isAbortError(error)) {
        throw error;
      }
      throw error;
    }
  }

  return Object.freeze({ loadScope });
}

function validateGeoJson(geoJson) {
  if (geoJson?.type !== 'FeatureCollection' || !Array.isArray(geoJson.features) || geoJson.features.length === 0) {
    throw new MapValidationError('Map must be a non-empty FeatureCollection');
  }

  for (const feature of geoJson.features) {
    if (!['Polygon', 'MultiPolygon'].includes(feature?.geometry?.type)) {
      throw new MapValidationError('Map features must use Polygon or MultiPolygon geometry');
    }
    if (!feature.properties?.adcode) {
      throw new MapValidationError('Map features must include properties.adcode');
    }
  }
}

function isAbortError(error) {
  return error?.name === 'AbortError';
}
