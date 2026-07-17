export function rectangleFeature(adcode, name, bounds) {
  const [west, south, east, north] = bounds;
  const center = [(west + east) / 2, (south + north) / 2];

  return {
    type: 'Feature',
    properties: { adcode: String(adcode), name, center },
    geometry: {
      type: 'Polygon',
      coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]]
    }
  };
}

export function featureCollection(features) {
  return { type: 'FeatureCollection', features };
}

export const mapFixtures = Object.freeze({
  '100000': featureCollection([
    rectangleFeature('440000', 'Guangdong', [109.5, 20.0, 117.5, 25.5]),
    rectangleFeature('110000', 'Beijing', [115.7, 39.4, 117.1, 40.4]),
    rectangleFeature('460000', 'Hainan', [108.5, 18.0, 111.5, 20.5]),
    rectangleFeature('810000', 'Hong Kong', [113.8, 22.1, 114.5, 22.6]),
    rectangleFeature('820000', 'Macao', [113.4, 22.0, 113.7, 22.3]),
    rectangleFeature('710000', 'Taiwan', [120.0, 22.0, 122.2, 25.5])
  ]),
  '440000': featureCollection([
    rectangleFeature('440100', 'Guangzhou', [112.8, 22.8, 113.7, 23.7])
  ]),
  '440100': featureCollection([
    rectangleFeature('440106', 'Tianhe', [113.3, 23.0, 113.5, 23.3])
  ]),
  '110000': featureCollection([
    rectangleFeature('110101', 'Dongcheng', [116.3, 39.8, 116.6, 40.0])
  ]),
  '460000': featureCollection([
    rectangleFeature('460100', 'Haikou', [110.0, 19.8, 110.4, 20.3]),
    rectangleFeature('460200', 'Sanya', [109.3, 18.0, 109.8, 18.5]),
    rectangleFeature('469005', 'Wenchang', [110.5, 19.3, 111.1, 19.8])
  ]),
  '810000': featureCollection([
    rectangleFeature('810001', 'Central and Western', [114.0, 22.2, 114.3, 22.4])
  ]),
  '710000': featureCollection([
    rectangleFeature('710100', 'Taipei', [121.4, 24.9, 121.7, 25.2])
  ])
});
