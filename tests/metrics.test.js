import { describe, expect, it } from 'vitest';
import { districts } from '../src/data/cityData.js';
import {
  getCitySummary,
  getDistrictMetric,
  getHeatColor,
  getNextDistrictId,
  getTrend
} from '../src/state/metrics.js';

describe('城市指标计算', () => {
  it('读取指定时间段的区域指标', () => {
    const metric = getDistrictMetric(districts[0], 'evening');
    expect(metric.heat).toBe(94);
    expect(metric.people).toBe(31200);
  });

  it('根据热力值返回稳定颜色', () => {
    expect(getHeatColor(90)).toBe('#ff5a3d');
    expect(getHeatColor(72)).toBe('#f59e0b');
    expect(getHeatColor(58)).toBe('#38d6b7');
    expect(getHeatColor(30)).toBe('#36a3ff');
  });

  it('计算城市总览和最热区域', () => {
    const summary = getCitySummary(districts, 'evening');
    expect(summary.hottestDistrictName).toBe('交通枢纽');
    expect(summary.topDistricts).toHaveLength(3);
    expect(summary.totalPeople).toBeGreaterThan(100000);
  });

  it('计算趋势变化', () => {
    expect(getTrend(districts[0], 'evening')).toBe(6);
    expect(getTrend(districts[0], 'morning')).toBe(0);
  });

  it('支持键盘选择下一个和上一个区域', () => {
    expect(getNextDistrictId(districts, 'central', 1)).toBe('river');
    expect(getNextDistrictId(districts, 'central', -1)).toBe('park');
  });
});
