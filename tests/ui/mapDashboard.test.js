import { describe, expect, it } from 'vitest';
import { formatMapSourceLabel } from '../../src/ui/mapDashboard.js';

describe('map dashboard provenance label', () => {
  it('labels reviewed published provenance as published data', () => {
    expect(formatMapSourceLabel({ mode: 'published', publishable: true })).toBe('已审核发布地图');
  });

  it('labels an unpublishable non-fixture provenance as an unverified prototype', () => {
    expect(formatMapSourceLabel({ mode: 'prototype', publishable: false })).toBe('未验证本机原型地图');
  });
});
