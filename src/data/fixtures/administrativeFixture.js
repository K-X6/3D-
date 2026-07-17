export const administrativeFixture = Object.freeze([
  node('100000', '全国', '全国', 'country', null, false, [104.0, 35.0]),
  node('440000', '广东省', '广东', 'province', '100000', false, [113.2665, 23.1322]),
  node('440100', '广州市', '广州', 'prefecture-city', '440000', false, [113.2644, 23.1291]),
  node('440106', '天河区', '天河', 'district', '440100', true, [113.3612, 23.1247]),
  node('110000', '北京市', '北京', 'municipality', '100000', false, [116.4074, 39.9042]),
  node('110101', '东城区', '东城', 'district', '110000', true, [116.4164, 39.9289]),
  node('460000', '海南省', '海南', 'province', '100000', false, [110.3492, 20.0174]),
  node('460100', '海口市', '海口', 'prefecture-city', '460000', true, [110.1983, 20.0440]),
  node('460200', '三亚市', '三亚', 'prefecture-city', '460000', true, [109.5119, 18.2528]),
  node('469005', '文昌市', '文昌', 'province-direct-county-city', '460000', true, [110.7977, 19.5433]),
  node('810000', '香港特别行政区', '香港', 'special-region', '100000', false, [114.1694, 22.3193]),
  node('810001', '中西区', '中西区', 'district', '810000', true, [114.1544, 22.2819]),
  node('820000', '澳门特别行政区', '澳门', 'special-region', '100000', true, [113.5439, 22.1987]),
  node('710000', '台湾省', '台湾', 'province', '100000', false, [121.5654, 25.0330]),
  node('710100', '台北市', '台北', 'county-city', '710000', true, [121.5654, 25.0330])
]);

function node(adcode, name, shortName, type, parentAdcode, isLeaf, representativePoint) {
  return Object.freeze({
    adcode,
    name,
    shortName,
    type,
    parentAdcode,
    isLeaf,
    representativePoint: Object.freeze(representativePoint)
  });
}
