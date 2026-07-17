import { geoMercator } from 'd3-geo';
import * as THREE from 'three';

export function createMapProjection(geoJson, { width = 18, height = 14 } = {}) {
  const projection = geoMercator().fitExtent([[0, 0], [width, height]], geoJson);

  return ([longitude, latitude]) => {
    const point = projection([longitude, latitude]);
    if (!point) throw new Error('Unable to project coordinate');
    return new THREE.Vector2(point[0] - width / 2, -(point[1] - height / 2));
  };
}

export function featureToShapes(feature, projection) {
  const geometry = feature?.geometry;
  const polygons = geometry?.type === 'Polygon'
    ? [geometry.coordinates]
    : geometry?.type === 'MultiPolygon'
      ? geometry.coordinates
      : null;

  if (!polygons) {
    throw new Error('Feature geometry must be a Polygon or MultiPolygon');
  }

  return polygons.map((polygon) => polygonToShape(polygon, projection));
}

export function getFeatureAnchor(feature, projection) {
  const center = feature?.properties?.center ?? boundingBoxCenter(feature?.geometry);
  return projection(center);
}

function polygonToShape(polygon, projection) {
  const [outerRing, ...holeRings] = polygon ?? [];
  const shape = new THREE.Shape();
  addRingToPath(shape, outerRing, projection);

  for (const holeRing of holeRings) {
    const hole = new THREE.Path();
    addRingToPath(hole, holeRing, projection);
    shape.holes.push(hole);
  }

  return shape;
}

function addRingToPath(path, ring, projection) {
  const coordinates = withoutClosingCoordinate(ring);
  if (new Set(coordinates.map(([longitude, latitude]) => `${longitude},${latitude}`)).size < 3) {
    throw new Error('Polygon rings must contain at least three distinct points');
  }

  const [firstCoordinate, ...remainingCoordinates] = coordinates;
  const firstPoint = projection(firstCoordinate);
  path.moveTo(firstPoint.x, firstPoint.y);

  for (const coordinate of remainingCoordinates) {
    const point = projection(coordinate);
    path.lineTo(point.x, point.y);
  }
}

function withoutClosingCoordinate(ring) {
  if (!Array.isArray(ring) || ring.length === 0) {
    return [];
  }

  const first = ring[0];
  const last = ring.at(-1);
  return first?.[0] === last?.[0] && first?.[1] === last?.[1] ? ring.slice(0, -1) : ring;
}

function boundingBoxCenter(geometry) {
  const coordinates = [];
  collectCoordinates(geometry?.coordinates, coordinates);
  if (coordinates.length === 0) {
    throw new Error('Feature geometry must contain coordinates');
  }

  const longitudes = coordinates.map(([longitude]) => longitude);
  const latitudes = coordinates.map(([, latitude]) => latitude);
  return [
    (Math.min(...longitudes) + Math.max(...longitudes)) / 2,
    (Math.min(...latitudes) + Math.max(...latitudes)) / 2
  ];
}

function collectCoordinates(value, coordinates) {
  if (!Array.isArray(value)) return;
  if (typeof value[0] === 'number' && typeof value[1] === 'number') {
    coordinates.push(value);
    return;
  }
  for (const child of value) {
    collectCoordinates(child, coordinates);
  }
}
