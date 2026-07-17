import { describe, expect, it } from 'vitest';
import {
  aggregateTemperature,
  getTemperatureColor,
  getRelativeTemperatureHeight,
  roundTemperature,
  summarizeVisibleRegions
} from '../../src/weather/temperatureMetrics.js';
import { WEATHER_FIXTURE_LABEL, weatherFixtureByAdcode } from '../../src/data/fixtures/weatherFixture.js';

describe('temperature metrics', () => {
  it('rounds before applying fixed color bands', () => {
    expect(roundTemperature(27.97)).toBe(28);
    expect(getTemperatureColor(27.97)).toBe('#f08a24');
    expect(getTemperatureColor(null)).toBe('#62717d');
  });

  it('rounds temperatures to one decimal before choosing a color band', () => {
    expect(roundTemperature(27.5)).toBe(27.5);
    expect(getTemperatureColor(27.5)).toBe('#d6bd35');
  });

  it('returns null for every missing or non-finite temperature', () => {
    expect(roundTemperature(undefined)).toBeNull();
    expect(roundTemperature('')).toBeNull();
    expect(roundTemperature(Number.NaN)).toBeNull();
    expect(roundTemperature(Infinity)).toBeNull();
  });

  it('uses the exact lower bounds of every fixed color band', () => {
    expect(getTemperatureColor(-10)).toBe('#2878c8');
    expect(getTemperatureColor(0)).toBe('#27b6c7');
    expect(getTemperatureColor(10)).toBe('#43b66e');
    expect(getTemperatureColor(20)).toBe('#d6bd35');
    expect(getTemperatureColor(28)).toBe('#f08a24');
    expect(getTemperatureColor(35)).toBe('#dd4b39');
  });

  it('marks an aggregate insufficient below half coverage', () => {
    expect(aggregateTemperature([{ temperature: 31, freshness: 'fresh' }], 3)).toMatchObject({
      status: 'insufficient',
      validCount: 1,
      totalCount: 3
    });
  });

  it('reports stale composition without hiding the mean', () => {
    expect(
      aggregateTemperature(
        [
          { temperature: 30.04, freshness: 'fresh', validAt: '2026-07-17T12:00+08:00' },
          { temperature: 32.06, freshness: 'stale', validAt: '2026-07-17T11:00+08:00' }
        ],
        2
      )
    ).toMatchObject({
      status: 'available',
      temperature: 31.1,
      freshCount: 1,
      staleCount: 1
    });
  });

  it('keeps valid time bounds and ignores invalid temperatures in an aggregate', () => {
    expect(
      aggregateTemperature(
        [
          { temperature: 30, freshness: 'fresh', validAt: '2026-07-17T12:00:00+08:00' },
          { temperature: null, freshness: 'fresh', validAt: '2026-07-17T10:00:00+08:00' },
          { temperature: 32, freshness: 'stale', validAt: '2026-07-17T11:00:00+08:00' }
        ],
        3
      )
    ).toMatchObject({
      status: 'available',
      temperature: 31,
      validCount: 2,
      totalCount: 3,
      freshCount: 1,
      staleCount: 1,
      earliestValidAt: '2026-07-17T11:00:00+08:00',
      latestValidAt: '2026-07-17T12:00:00+08:00'
    });
  });

  it('sorts aggregate valid times by their actual instant and ignores invalid timestamps', () => {
    expect(
      aggregateTemperature(
        [
          { temperature: 30, freshness: 'fresh', validAt: '2026-07-17T12:00:00+08:00' },
          { temperature: 32, freshness: 'fresh', validAt: '2026-07-17T06:30:00+00:00' },
          { temperature: 31, freshness: 'fresh', validAt: 'not-a-timestamp' }
        ],
        3
      )
    ).toMatchObject({
      earliestValidAt: '2026-07-17T12:00:00+08:00',
      latestValidAt: '2026-07-17T06:30:00+00:00'
    });
  });

  it('uses stable adcode ordering for tied rankings', () => {
    const summary = summarizeVisibleRegions([
      { adcode: '2', name: '乙', temperature: 20 },
      { adcode: '1', name: '甲', temperature: 20 }
    ]);
    expect(summary.ranked.map((item) => item.adcode)).toEqual(['1', '2']);
  });

  it('uses adcode ordering when temperatures tie after rounding to one decimal', () => {
    const summary = summarizeVisibleRegions([
      { adcode: '2', name: '乙', temperature: 20.04 },
      { adcode: '1', name: '甲', temperature: 20.0 }
    ]);
    expect(summary.ranked.map((item) => item.adcode)).toEqual(['1', '2']);
  });

  it('omits missing and insufficient regions from the visible summary', () => {
    expect(
      summarizeVisibleRegions([
        { adcode: '3', name: '丙', temperature: null, status: 'available' },
        { adcode: '2', name: '乙', temperature: 25, status: 'insufficient' },
        { adcode: '1', name: '甲', temperature: 30, status: 'available' }
      ])
    ).toMatchObject({
      temperature: 30,
      hottest: { adcode: '1' },
      coldest: { adcode: '1' },
      ranked: [{ adcode: '1' }]
    });
  });

  it('normalizes map height against the visible temperature range', () => {
    expect(getRelativeTemperatureHeight(31.2, 27, 36)).toBeCloseTo(0.3033, 4);
    expect(getRelativeTemperatureHeight(null, 27, 36)).toBe(0);
    expect(getRelativeTemperatureHeight(30, 30, 30)).toBe(0);
  });

  it('exports the exact frozen fixture records', () => {
    expect(Object.isFrozen(weatherFixtureByAdcode)).toBe(true);
    expect(weatherFixtureByAdcode).toEqual({
      '440100': expect.objectContaining({ adcode: '440100', temperature: 30, freshness: 'fresh' }),
      '440106': expect.objectContaining({ adcode: '440106', temperature: 31.2, freshness: 'fresh' }),
      '110101': expect.objectContaining({ adcode: '110101', temperature: 27, freshness: 'fresh' }),
      '460100': expect.objectContaining({ adcode: '460100', temperature: 35, freshness: 'fresh' }),
      '460200': expect.objectContaining({ adcode: '460200', temperature: 34, freshness: 'fresh' }),
      '469005': expect.objectContaining({ adcode: '469005', temperature: 36, freshness: 'fresh' }),
      '810001': expect.objectContaining({ adcode: '810001', temperature: 30, freshness: 'fresh' }),
      '820000': expect.objectContaining({ adcode: '820000', temperature: 31, freshness: 'fresh' }),
      '710100': expect.objectContaining({ adcode: '710100', temperature: 29, freshness: 'fresh' })
    });
    expect(Object.keys(weatherFixtureByAdcode)).toHaveLength(9);
    expect(weatherFixtureByAdcode['440000']).toBeUndefined();
    expect(weatherFixtureByAdcode['440100']).toMatchObject({
      validAt: '2026-07-17T12:00:00+08:00',
      fetchedAt: '2026-07-17T12:00:00+08:00',
      source: 'fixture'
    });
  });

  it('exports a frozen Chinese fixture label while keeping record sources fixed', () => {
    expect(WEATHER_FIXTURE_LABEL).toBe('模型估算测试数据');
    expect(Object.isFrozen(WEATHER_FIXTURE_LABEL)).toBe(true);
    expect(Object.values(weatherFixtureByAdcode).every((record) => record.source === 'fixture')).toBe(true);
  });
});
