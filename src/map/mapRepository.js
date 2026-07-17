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
    validateGeometryCoordinates(feature.geometry);
  }
}

function validateGeometryCoordinates(geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  if (!Array.isArray(polygons) || polygons.length === 0) {
    throw new MapValidationError('Map geometry must contain polygons');
  }

  for (const polygon of polygons) {
    if (!Array.isArray(polygon) || polygon.length === 0) {
      throw new MapValidationError('Map polygons must contain linear rings');
    }
    for (const ring of polygon) validateLinearRing(ring);
  }
}

function validateLinearRing(ring) {
  if (!Array.isArray(ring) || ring.length < 4) {
    throw new MapValidationError('Map linear rings must contain at least four positions');
  }

  for (const position of ring) {
    if (!Array.isArray(position) || position.length < 2
      || !Number.isFinite(position[0]) || !Number.isFinite(position[1])) {
      throw new MapValidationError('Map positions must contain finite longitude and latitude values');
    }
  }

  const first = ring[0];
  const last = ring.at(-1);
  if (first[0] !== last[0] || first[1] !== last[1]) {
    throw new MapValidationError('Map linear rings must be closed');
  }
}

function isAbortError(error) {
  return error?.name === 'AbortError';
}
