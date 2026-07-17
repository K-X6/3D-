import { describe, expect, it } from 'vitest';
import {
  REQUIRED_RENDERER_METHODS,
  ThreeMapRenderer,
  normalizeRendererView
} from '../../src/map/ThreeMapRenderer.js';

const REQUIRED_METHODS = [
  'setScope',
  'setSelection',
  'focusRegion',
  'resetView',
  'getRegionScreenPoint',
  'getDiagnostics',
  'dispose'
];

describe('ThreeMapRenderer contract', () => {
  it('exports the exact required renderer methods in contract order', () => {
    expect(REQUIRED_RENDERER_METHODS).toStrictEqual(REQUIRED_METHODS);
  });

  it('implements every required method on the renderer prototype', () => {
    for (const method of REQUIRED_RENDERER_METHODS) {
      expect(ThreeMapRenderer.prototype[method], method).toBeTypeOf('function');
    }
  });

  it('rejects duplicate business-region adcodes', () => {
    const view = rendererView([
      region('440100'),
      region('440100')
    ]);

    expect(() => normalizeRendererView(view)).toThrow(/duplicate.*440100/i);
  });

  it('rejects a business region missing from the GeoJSON', () => {
    const view = rendererView([region('440300')]);

    expect(() => normalizeRendererView(view)).toThrow(/440300.*GeoJSON/i);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    'rejects the non-finite region height %s',
    (height) => {
      const view = rendererView([{ ...region('440100'), height }]);

      expect(() => normalizeRendererView(view)).toThrow(/440100.*finite height/i);
    }
  );

  it('accepts GeoJSON features that are absent from the business regions', () => {
    const view = rendererView([region('440100')]);

    expect(normalizeRendererView(view)).toEqual(view);
  });
});

function rendererView(regions) {
  return {
    geoJson: {
      type: 'FeatureCollection',
      features: [polygonFeature('440100'), polygonFeature('440200')]
    },
    regions
  };
}

function region(adcode) {
  return {
    adcode,
    temperature: 30,
    color: '#e95d39',
    height: 1.5,
    selected: false
  };
}

function polygonFeature(adcode) {
  return {
    type: 'Feature',
    properties: { adcode },
    geometry: {
      type: 'Polygon',
      coordinates: [[[113, 23], [114, 23], [114, 24], [113, 24], [113, 23]]]
    }
  };
}
