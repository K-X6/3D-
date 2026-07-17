import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  createMapProjection,
  featureToShapes,
  getFeatureAnchor
} from '../../src/map/geoGeometry.js';

const geoJson = {
  type: 'FeatureCollection',
  features: [
    polygonFeature([
      [[113, 23], [114, 23], [114, 24], [113, 24], [113, 23]]
    ])
  ]
};

describe('GeoJSON geometry conversion', () => {
  it('projects fixture coordinates inside an 18 by 14 map', () => {
    const projection = createMapProjection(geoJson, { width: 18, height: 14 });

    for (const coordinate of geoJson.features[0].geometry.coordinates[0]) {
      const point = projection(coordinate);
      expect(point.x).toBeGreaterThanOrEqual(-9);
      expect(point.x).toBeLessThanOrEqual(9);
      expect(point.y).toBeGreaterThanOrEqual(-7);
      expect(point.y).toBeLessThanOrEqual(7);
    }
  });

  it('converts a Polygon exterior into one Shape without repeating its closing point', () => {
    const projection = ([longitude, latitude]) => new THREE.Vector2(longitude, latitude);
    const feature = polygonFeature([
      [[0, 0], [4, 0], [0, 3], [0, 0]]
    ]);

    const shapes = featureToShapes(feature, projection);

    expect(shapes).toHaveLength(1);
    expect(shapes[0]).toBeInstanceOf(THREE.Shape);
    expect(shapes[0].getPoints()).toHaveLength(3);
  });

  it('converts Polygon interior rings into Shape holes', () => {
    const projection = ([longitude, latitude]) => new THREE.Vector2(longitude, latitude);
    const feature = polygonFeature([
      [[0, 0], [6, 0], [6, 6], [0, 6], [0, 0]],
      [[1, 1], [1, 2], [2, 2], [2, 1], [1, 1]]
    ]);

    const [shape] = featureToShapes(feature, projection);

    expect(shape.holes).toHaveLength(1);
    expect(shape.holes[0]).toBeInstanceOf(THREE.Path);
    expect(shape.holes[0].getPoints()).toHaveLength(4);
  });

  it('converts every MultiPolygon member into its own Shape', () => {
    const projection = ([longitude, latitude]) => new THREE.Vector2(longitude, latitude);
    const feature = {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'MultiPolygon',
        coordinates: [
          [[[0, 0], [1, 0], [0, 1], [0, 0]]],
          [[[3, 3], [4, 3], [3, 4], [3, 3]]]
        ]
      }
    };

    expect(featureToShapes(feature, projection)).toHaveLength(2);
  });

  it('uses a feature center as its label anchor when present', () => {
    const projection = ([longitude, latitude]) => new THREE.Vector2(longitude * 2, latitude * 3);
    const feature = polygonFeature([[[0, 0], [4, 0], [4, 2], [0, 2], [0, 0]]], [2, 1]);

    expect(getFeatureAnchor(feature, projection)).toEqual(new THREE.Vector2(4, 3));
  });

  it('uses the bounding-box center as its label anchor when center is absent', () => {
    const projection = ([longitude, latitude]) => new THREE.Vector2(longitude * 2, latitude * 3);
    const feature = polygonFeature([[[0, 0], [4, 0], [4, 2], [0, 2], [0, 0]]]);

    expect(getFeatureAnchor(feature, projection)).toEqual(new THREE.Vector2(4, 3));
  });

  it('rejects rings with fewer than three distinct points', () => {
    const projection = ([longitude, latitude]) => new THREE.Vector2(longitude, latitude);
    const feature = polygonFeature([[[0, 0], [1, 1], [0, 0]]]);

    expect(() => featureToShapes(feature, projection)).toThrow(/three distinct points/i);
  });
});

function polygonFeature(coordinates, center) {
  return {
    type: 'Feature',
    properties: center ? { center } : {},
    geometry: { type: 'Polygon', coordinates }
  };
}
