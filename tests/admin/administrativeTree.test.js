import { describe, expect, it } from 'vitest';
import { createAdministrativeTree } from '../../src/admin/administrativeTree.js';
import { administrativeFixture } from '../../src/data/fixtures/administrativeFixture.js';

describe('administrative tree', () => {
  const tree = createAdministrativeTree(administrativeFixture);

  it('supports a normal province-city-county path', () => {
    expect(tree.getPath('440106').map((node) => node.name)).toEqual([
      '全国',
      '广东省',
      '广州市',
      '天河区'
    ]);
  });

  it('supports a municipality that goes directly to districts', () => {
    expect(tree.getPath('110101').map((node) => node.name)).toEqual([
      '全国',
      '北京市',
      '东城区'
    ]);
  });

  it('keeps a province-direct county-level city beside prefecture cities', () => {
    expect(tree.getChildren('460000').map((node) => node.adcode)).toEqual([
      '460100',
      '460200',
      '469005'
    ]);
    expect(tree.canDrillDown('469005')).toBe(false);
  });

  it('returns a reusable frozen empty children array for unknown adcodes', () => {
    const children = tree.getChildren('unknown');

    expect(children).toBe(tree.getChildren('also-unknown'));
    expect(Object.isFrozen(children)).toBe(true);
  });

  it('searches names, short names, and adcodes with complete paths', () => {
    expect(tree.search('天河')).toEqual([
      expect.objectContaining({
        adcode: '440106',
        pathLabel: '全国 / 广东省 / 广州市 / 天河区'
      })
    ]);
    expect(tree.search('110101')[0].name).toBe('东城区');
    expect(tree.search('   ')).toEqual([]);
  });

  it('rejects duplicate codes and missing parents', () => {
    expect(() => createAdministrativeTree([...administrativeFixture, administrativeFixture[0]])).toThrow(
      /duplicate adcode/
    );
    expect(() =>
      createAdministrativeTree([
        { ...administrativeFixture[1], adcode: '990000', parentAdcode: 'missing' }
      ])
    ).toThrow(/missing parent/);
  });
});
