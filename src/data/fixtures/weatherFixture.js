import { normalizeWeatherSnapshot } from '../../weather/weatherSnapshot.js';

const FIXTURE_TIME = '2026-07-17T12:00:00+08:00';

export const WEATHER_FIXTURE_LABEL = '模型估算测试数据';

export const weatherFixtureByAdcode = Object.freeze({
  '440100': record('440100', {
    temperature: 30, condition: '多云', feelsLike: 33, high: 32, low: 26,
    humidity: 70, windDirection: '东南风', windLevel: '3级'
  }),
  '440106': record('440106', {
    temperature: 31.2, condition: '多云', feelsLike: 34.1, high: 33, low: 27,
    humidity: 72, windDirection: '东南风', windLevel: '3级'
  }),
  '110101': record('110101', {
    temperature: 27, condition: '晴', feelsLike: 26.3, high: 30, low: 21,
    humidity: 42, windDirection: '北风', windLevel: '2级'
  }),
  '460100': record('460100', {
    temperature: 35, condition: '多云', feelsLike: 39, high: 36, low: 28,
    humidity: 76, windDirection: '南风', windLevel: '3级'
  }),
  '460200': record('460200', {
    temperature: 34, condition: '小雨', feelsLike: 38, high: 35, low: 27,
    humidity: 83, windDirection: '东南风', windLevel: '4级'
  }),
  '469005': record('469005', {
    temperature: 36, condition: '晴', feelsLike: 40, high: 37, low: 28,
    humidity: 68, windDirection: '南风', windLevel: '3级'
  }),
  '810001': record('810001', {
    temperature: 30, condition: '小雨', feelsLike: 33.5, high: 31, low: 26,
    humidity: 86, windDirection: '东风', windLevel: '3级'
  }),
  '820000': record('820000', { temperature: 31 }),
  '710100': record('710100', {
    temperature: 29, condition: '多云', feelsLike: 31, high: 31, low: 25,
    humidity: 74, windDirection: '东风', windLevel: '2级'
  })
});

function record(adcode, fields) {
  return normalizeWeatherSnapshot({
    adcode,
    ...fields,
    observedAt: FIXTURE_TIME,
    validAt: FIXTURE_TIME,
    fetchedAt: FIXTURE_TIME,
    freshness: 'fresh',
    source: 'fixture'
  });
}
