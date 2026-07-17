const FIXTURE_TIME = '2026-07-17T12:00:00+08:00';

export const WEATHER_FIXTURE_LABEL = '模型估算测试数据';

export const weatherFixtureByAdcode = Object.freeze({
  '440100': record('440100', 30.0),
  '440106': record('440106', 31.2),
  '110101': record('110101', 27.0),
  '460100': record('460100', 35.0),
  '460200': record('460200', 34.0),
  '469005': record('469005', 36.0),
  '810001': record('810001', 30.0),
  '820000': record('820000', 31.0),
  '710100': record('710100', 29.0)
});

function record(adcode, temperature) {
  return Object.freeze({
    adcode,
    temperature,
    freshness: 'fresh',
    validAt: FIXTURE_TIME,
    fetchedAt: FIXTURE_TIME,
    source: 'fixture'
  });
}
