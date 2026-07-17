import { describe, expect, it } from 'vitest';
import { normalizeWeatherSnapshot } from '../../src/weather/weatherSnapshot.js';

describe('weather snapshot', () => {
  it('normalizes a complete fixture without inventing missing values', () => {
    const snapshot = normalizeWeatherSnapshot({
      adcode: 440106,
      temperature: 31.2,
      condition: '多云',
      feelsLike: 34.1,
      high: 33,
      low: 27,
      humidity: 72,
      windDirection: '东南风',
      windLevel: '3级',
      observedAt: '2026-07-17T12:00:00+08:00',
      source: 'fixture'
    });

    expect(snapshot).toEqual(expect.objectContaining({
      adcode: '440106',
      condition: '多云',
      humidity: 72,
      status: 'available'
    }));
    expect(Object.isFrozen(snapshot)).toBe(true);
  });

  it('uses null for absent optional weather fields', () => {
    const snapshot = normalizeWeatherSnapshot({ adcode: '110101', temperature: 27 });

    expect(snapshot.condition).toBeNull();
    expect(snapshot.feelsLike).toBeNull();
    expect(snapshot.humidity).toBeNull();
  });

  it('marks a record without finite temperature as missing', () => {
    expect(normalizeWeatherSnapshot({ adcode: '110101', temperature: null }).status).toBe('missing');
  });

  it('preserves an explicit service error status', () => {
    expect(normalizeWeatherSnapshot({
      adcode: '110101',
      temperature: null,
      status: 'error'
    }).status).toBe('error');
  });
});
