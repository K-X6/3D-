# 中国温度地图分层下钻实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把全国、省市和区县导航改造成按行政范围切换的轻微 3D 地图，下钻后显示目标地区的子级行政板块和天气面板，而不是温度柱或被伪装成真实地图的合成矩形。

**Architecture:** 行政树继续负责层级关系；新增地图清单负责范围、来源和预期子节点，地图仓库加载后必须按清单校验覆盖率。渲染器只使用统一基础厚度，温度通过颜色表达，选择通过轻微 Y 轴偏移表达。天气样例和后续实时服务统一输出 `WeatherSnapshot`，应用控制器继续以原子导航提交新范围。

**Tech Stack:** Vite 5、原生 JavaScript ES modules、Three.js 0.166、d3-geo 3、Vitest 1.6、Playwright 1.45。

## Global Constraints

- 本计划只实施阶段 A“地图式下钻”；实时天气接入使用后续独立计划。
- 全国显示省级板块，省和自治区显示市级板块，城市、直辖市和特别行政区显示区县，区县以下终止。
- 温度只控制颜色，不控制几何挤出高度；所有板块基础厚度一致，只有选中板块轻微抬高。
- 用户先选择地区查看数据，再使用“进入下一级”切换地图。
- 新地图完成前保留已提交地图；失败时保留原地图并聚焦重试按钮。
- 第一阶段天气数据必须显示“模型估算测试数据”，缺失字段显示“暂无数据”。
- 合成 GeoJSON 只用于自动化测试；用户模式不能把矩形测试几何当成真实地图。
- 来源、许可、行政版本、坐标系或校验和缺失的真实地图不能提交到 GitHub 正式数据目录。
- 不新增运行时依赖；所有可见普通控件点击区域至少为 44px。
- 每个任务遵循测试先行，专项测试通过后提交，禁止顺手重构无关模块。

## Scope Decomposition

本计划交付可工作的分层下钻引擎、地图数据审计工具和代表性纵向切片测试。全国真实 GeoJSON 数据包属于独立的数据获取与合规工作：执行到任务 2 后会生成明确缺口报告；只有获得来源和许可均合格的数据包，才执行全国数据入库，不允许用来源不明的本机文件跨过门禁。

---

### Task 1: 建立地图清单与范围覆盖契约

**Files:**
- Create: `src/map/mapManifest.js`
- Create: `src/data/fixtures/mapManifestFixture.js`
- Create: `src/data/localPrototypeMapManifest.js`
- Create: `tests/map/mapManifest.test.js`
- Modify: `src/map/mapRepository.js`
- Modify: `tests/map/mapRepository.test.js`

**Interfaces:**
- Produces: `createMapManifest(entries)`，返回 `{ getScope(adcode), listScopes() }`。
- Produces: `assertScopeMatchesManifest(geoJson, scopeEntry)`，成功时返回原 `geoJson`，失败时抛出 `MapValidationError`。
- Produces: `mapManifestFixture` 只描述合成测试几何；`localPrototypeMapManifest` 只描述来源未核实的本机原型文件。
- `scopeEntry` 字段固定为 `scopeAdcode`、`parentAdcode`、`level`、`path`、`expectedChildAdcodes`、`coverage`、`version`、`crs`、`source`、`license`、`checksum`、`publishable`、`mode`。
- Consumes: 现有 `MapValidationError` 和 `createMapRepository()`。

- [ ] **Step 1: 写地图清单失败测试**

在 `tests/map/mapManifest.test.js` 写入：

```js
import { describe, expect, it } from 'vitest';
import { createMapManifest } from '../../src/map/mapManifest.js';

const rootEntry = {
  scopeAdcode: '100000',
  parentAdcode: null,
  level: 'country',
  path: '/maps/local-only/100000.json',
  expectedChildAdcodes: ['110000', '440000'],
  coverage: 'subset',
  version: '2026-07-17',
  crs: 'EPSG:4326',
  source: 'synthetic-test-geometry',
  license: 'test-only',
  checksum: 'fixture:100000',
  publishable: false,
  mode: 'fixture'
};

describe('map manifest', () => {
  it('normalizes codes and returns immutable scope entries', () => {
    const manifest = createMapManifest([rootEntry]);
    const scope = manifest.getScope(100000);

    expect(scope.scopeAdcode).toBe('100000');
    expect(scope.expectedChildAdcodes).toEqual(['110000', '440000']);
    expect(Object.isFrozen(scope)).toBe(true);
    expect(Object.isFrozen(scope.expectedChildAdcodes)).toBe(true);
  });

  it.each([
    [[rootEntry, rootEntry], /duplicate scope/i],
    [[{ ...rootEntry, expectedChildAdcodes: ['110000', '110000'] }], /duplicate child/i],
    [[{ ...rootEntry, publishable: true, coverage: 'subset' }], /exact coverage/i],
    [[{ ...rootEntry, publishable: true, coverage: 'exact', license: '' }], /license/i],
    [[{ ...rootEntry, publishable: true, coverage: 'exact', checksum: '' }], /checksum/i]
  ])('rejects invalid entries', (entries, message) => {
    expect(() => createMapManifest(entries)).toThrow(message);
  });
});
```

- [ ] **Step 2: 运行测试并确认缺少模块**

Run: `npx.cmd vitest run tests/map/mapManifest.test.js`

Expected: FAIL，错误包含 `Failed to resolve import "../../src/map/mapManifest.js"`。

- [ ] **Step 3: 实现清单模块**

在 `src/map/mapManifest.js` 写入：

```js
const REQUIRED_TEXT_FIELDS = ['level', 'path', 'coverage', 'version', 'crs', 'source', 'license', 'checksum', 'mode'];

export function createMapManifest(entries) {
  const scopes = new Map();

  for (const sourceEntry of entries) {
    const scopeAdcode = String(sourceEntry.scopeAdcode);
    if (scopes.has(scopeAdcode)) throw new Error(`duplicate scope: ${scopeAdcode}`);

    const expectedChildAdcodes = sourceEntry.expectedChildAdcodes.map(String);
    if (new Set(expectedChildAdcodes).size !== expectedChildAdcodes.length) {
      throw new Error(`duplicate child in scope: ${scopeAdcode}`);
    }
    for (const field of REQUIRED_TEXT_FIELDS) {
      if (typeof sourceEntry[field] !== 'string') throw new Error(`invalid ${field}: ${scopeAdcode}`);
    }
    if (sourceEntry.publishable && !sourceEntry.license.trim()) {
      throw new Error(`publishable scope requires license: ${scopeAdcode}`);
    }
    if (sourceEntry.publishable && !sourceEntry.checksum.trim()) {
      throw new Error(`publishable scope requires checksum: ${scopeAdcode}`);
    }
    if (sourceEntry.publishable && sourceEntry.coverage !== 'exact') {
      throw new Error(`publishable scope requires exact coverage: ${scopeAdcode}`);
    }
    if (!['exact', 'subset'].includes(sourceEntry.coverage)) {
      throw new Error(`invalid coverage: ${scopeAdcode}`);
    }

    scopes.set(scopeAdcode, Object.freeze({
      ...sourceEntry,
      scopeAdcode,
      parentAdcode: sourceEntry.parentAdcode === null ? null : String(sourceEntry.parentAdcode),
      expectedChildAdcodes: Object.freeze(expectedChildAdcodes)
    }));
  }

  return Object.freeze({
    getScope: (adcode) => scopes.get(String(adcode)),
    listScopes: () => Object.freeze([...scopes.values()])
  });
}
```

- [ ] **Step 4: 添加代表性测试清单**

在 `src/data/fixtures/mapManifestFixture.js` 创建 `mapManifestFixture`，准确列出 `100000`、`440000`、`440100`、`110000`、`460000`、`810000`、`710000` 七个现有测试范围。根范围使用 `coverage: 'subset'`，允许本机完整全国地图中尚未接入行政树的省级轮廓作为不可交互背景；其他测试范围使用 `coverage: 'exact'`。所有条目使用 `mode: 'fixture'`、`publishable: false`、`license: 'test-only'`、`crs: 'EPSG:4326'`。

核心导出为：

```js
import { createMapManifest } from '../../map/mapManifest.js';

export const mapManifestFixture = createMapManifest([
  {
    scopeAdcode: '100000',
    parentAdcode: null,
    level: 'country',
    path: '/maps/local-only/100000.json',
    expectedChildAdcodes: ['440000', '110000', '460000', '810000', '820000', '710000'],
    coverage: 'subset',
    version: 'fixture-2026-07-17',
    crs: 'EPSG:4326',
    source: 'synthetic-test-geometry',
    license: 'test-only',
    checksum: 'fixture:100000',
    publishable: false,
    mode: 'fixture'
  },
  {
    scopeAdcode: '440000',
    parentAdcode: '100000',
    level: 'province',
    path: '/maps/local-only/440000.json',
    expectedChildAdcodes: ['440100'],
    coverage: 'exact',
    version: 'fixture-2026-07-17',
    crs: 'EPSG:4326',
    source: 'synthetic-test-geometry',
    license: 'test-only',
    checksum: 'fixture:440000',
    publishable: false,
    mode: 'fixture'
  },
  {
    scopeAdcode: '440100',
    parentAdcode: '440000',
    level: 'prefecture-city',
    path: '/maps/local-only/440100.json',
    expectedChildAdcodes: ['440106'],
    coverage: 'exact',
    version: 'fixture-2026-07-17',
    crs: 'EPSG:4326',
    source: 'synthetic-test-geometry',
    license: 'test-only',
    checksum: 'fixture:440100',
    publishable: false,
    mode: 'fixture'
  },
  {
    scopeAdcode: '110000',
    parentAdcode: '100000',
    level: 'municipality',
    path: '/maps/local-only/110000.json',
    expectedChildAdcodes: ['110101'],
    coverage: 'exact',
    version: 'fixture-2026-07-17',
    crs: 'EPSG:4326',
    source: 'synthetic-test-geometry',
    license: 'test-only',
    checksum: 'fixture:110000',
    publishable: false,
    mode: 'fixture'
  },
  {
    scopeAdcode: '460000',
    parentAdcode: '100000',
    level: 'province',
    path: '/maps/local-only/460000.json',
    expectedChildAdcodes: ['460100', '460200', '469005'],
    coverage: 'exact',
    version: 'fixture-2026-07-17',
    crs: 'EPSG:4326',
    source: 'synthetic-test-geometry',
    license: 'test-only',
    checksum: 'fixture:460000',
    publishable: false,
    mode: 'fixture'
  },
  {
    scopeAdcode: '810000',
    parentAdcode: '100000',
    level: 'special-region',
    path: '/maps/local-only/810000.json',
    expectedChildAdcodes: ['810001'],
    coverage: 'exact',
    version: 'fixture-2026-07-17',
    crs: 'EPSG:4326',
    source: 'synthetic-test-geometry',
    license: 'test-only',
    checksum: 'fixture:810000',
    publishable: false,
    mode: 'fixture'
  },
  {
    scopeAdcode: '710000',
    parentAdcode: '100000',
    level: 'province',
    path: '/maps/local-only/710000.json',
    expectedChildAdcodes: ['710100'],
    coverage: 'exact',
    version: 'fixture-2026-07-17',
    crs: 'EPSG:4326',
    source: 'synthetic-test-geometry',
    license: 'test-only',
    checksum: 'fixture:710000',
    publishable: false,
    mode: 'fixture'
  }
]);
```

在 `src/data/localPrototypeMapManifest.js` 写入：

```js
import { mapManifestFixture } from './fixtures/mapManifestFixture.js';
import { createMapManifest } from '../map/mapManifest.js';

export const localPrototypeMapManifest = createMapManifest(
  mapManifestFixture.listScopes().map((scope) => ({
    ...scope,
    source: 'unverified-local-file',
    license: 'unverified',
    checksum: `unverified:${scope.scopeAdcode}`,
    publishable: false,
    mode: 'local-only'
  }))
);
```

该转换只替换来源元数据，不改变范围路径、层级和覆盖策略。它不能被正式发布清单复用。

- [ ] **Step 5: 先写范围覆盖失败测试**

在 `tests/map/mapRepository.test.js` 增加：

```js
it('rejects a map that omits a manifest child', async () => {
  const manifest = createMapManifest([scopeEntry(['440000', '110000'])]);
  const repository = createMapRepository({
    manifest,
    fetchImpl: async () => response(200, featureCollection([polygonFeature('440000', 'Guangdong')]))
  });

  await expect(repository.loadScope('100000')).rejects.toThrow(/missing child.*110000/i);
});

it('rejects duplicate and unexpected feature adcodes', async () => {
  const manifest = createMapManifest([scopeEntry(['440000'])]);
  const repository = createMapRepository({
    manifest,
    fetchImpl: async () => response(200, featureCollection([
      polygonFeature('440000', 'Guangdong'),
      polygonFeature('440000', 'Duplicate'),
      polygonFeature('110000', 'Unexpected')
    ]))
  });

  await expect(repository.loadScope('100000')).rejects.toThrow(/duplicate|unexpected/i);
});
```

同时在测试底部实现 `scopeEntry(expectedChildAdcodes)`，返回完整的根范围清单对象。

- [ ] **Step 6: 在地图仓库执行清单校验**

修改 `createMapRepository` 签名：

```js
export function createMapRepository({
  fetchImpl = fetch,
  fixtures = mapFixtures,
  manifest,
  allowFixtureFallback = false
} = {})
```

函数入口在第一次加载时检查 `manifest?.getScope`，缺失时抛出 `MapValidationError('Map manifest is required')`。把现有 `mapRepository.test.js` 中所有成功加载测试显式传入 `mapManifestFixture`，针对缺失或额外代码的测试传入测试内创建的精确清单，避免隐藏依赖。

在加载前要求 `manifest.getScope(scopeAdcode)` 存在，并把 `scopeEntry.path` 作为唯一请求地址，不再由 `baseUrl` 拼接路径；在本机地图或 fixture 通过几何校验后调用：

```js
export function assertScopeMatchesManifest(geoJson, scopeEntry) {
  validateGeoJson(geoJson);
  const seen = new Set();
  for (const feature of geoJson.features) {
    const adcode = String(feature.properties.adcode);
    if (seen.has(adcode)) throw new MapValidationError(`Map contains duplicate child ${adcode}`);
    seen.add(adcode);
  }

  for (const expected of scopeEntry.expectedChildAdcodes) {
    if (!seen.has(expected)) throw new MapValidationError(`Map is missing child ${expected}`);
  }
  for (const actual of seen) {
    if (scopeEntry.coverage === 'exact' && !scopeEntry.expectedChildAdcodes.includes(actual)) {
      throw new MapValidationError(`Map contains unexpected child ${actual}`);
    }
  }
  return geoJson;
}
```

只有 `response.status === 404 && allowFixtureFallback` 时才读取 `fixtures`。`provenance` 增加 `version`、`crs`、`license`、`publishable`。

- [ ] **Step 7: 运行地图测试**

Run: `npx.cmd vitest run tests/map/mapManifest.test.js tests/map/mapRepository.test.js`

Expected: PASS，两个测试文件全部通过。

- [ ] **Step 8: 提交任务 1**

```powershell
git add src/map/mapManifest.js src/map/mapRepository.js src/data/fixtures/mapManifestFixture.js src/data/localPrototypeMapManifest.js tests/map/mapManifest.test.js tests/map/mapRepository.test.js
git commit -m "feat: validate hierarchical map manifests"
```

---

### Task 2: 添加真实地图数据包审计门禁

**Files:**
- Create: `src/map/mapPackageAudit.js`
- Create: `scripts/audit-map-package.mjs`
- Create: `tests/map/mapPackageAudit.test.js`
- Create: `docs/map-data-onboarding.md`
- Modify: `package.json`

**Interfaces:**
- Consumes: `manifest.listScopes()` 和 `assertScopeMatchesManifest()`。
- Produces: `auditMapPackage({ manifest, loadGeoJson }) -> Promise<{ ok, issues, checkedScopes }>`。
- Produces CLI: `npm.cmd run audit:maps` 和严格模式 `npm.cmd run audit:maps -- --require-complete`。

- [ ] **Step 1: 写审计失败测试**

在 `tests/map/mapPackageAudit.test.js` 写入：

```js
import { describe, expect, it } from 'vitest';
import { auditMapPackage } from '../../src/map/mapPackageAudit.js';
import { createMapManifest } from '../../src/map/mapManifest.js';

describe('map package audit', () => {
  it('reports missing, unpublishable and invalid scopes separately', async () => {
    const manifest = createMapManifest([
      entry('100000', true),
      entry('440000', false),
      entry('440100', true)
    ]);
    const loadGeoJson = async (scope) => {
      if (scope.scopeAdcode === '100000') return validMap(scope.expectedChildAdcodes);
      if (scope.scopeAdcode === '440000') return null;
      return { type: 'FeatureCollection', features: [] };
    };

    const report = await auditMapPackage({ manifest, loadGeoJson });

    expect(report.ok).toBe(false);
    expect(report.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ scopeAdcode: '440000', code: 'missing-file' }),
      expect.objectContaining({ scopeAdcode: '440000', code: 'not-publishable' }),
      expect.objectContaining({ scopeAdcode: '440100', code: 'invalid-map' })
    ]));
  });
});

function entry(scopeAdcode, publishable) {
  return {
    scopeAdcode,
    parentAdcode: scopeAdcode === '100000' ? null : '100000',
    level: scopeAdcode === '100000' ? 'country' : 'province',
    path: `/maps/local-only/${scopeAdcode}.json`,
    expectedChildAdcodes: [`${scopeAdcode}:child`],
    coverage: 'exact',
    version: 'test-2026-07-17',
    crs: 'EPSG:4326',
    source: 'test-source',
    license: 'test-license',
    checksum: `test:${scopeAdcode}`,
    publishable,
    mode: 'test'
  };
}

function validMap(adcodes) {
  return {
    type: 'FeatureCollection',
    features: adcodes.map((adcode, index) => ({
      type: 'Feature',
      properties: { adcode },
      geometry: {
        type: 'Polygon',
        coordinates: [[
          [index, 0],
          [index + 0.5, 0],
          [index + 0.5, 0.5],
          [index, 0.5],
          [index, 0]
        ]]
      }
    }))
  };
}
```

- [ ] **Step 2: 运行并确认模块缺失**

Run: `npx.cmd vitest run tests/map/mapPackageAudit.test.js`

Expected: FAIL，错误包含 `Failed to resolve import "../../src/map/mapPackageAudit.js"`。

- [ ] **Step 3: 实现纯审计函数**

在 `src/map/mapPackageAudit.js` 写入：

```js
import { assertScopeMatchesManifest, MapValidationError } from './mapRepository.js';

export async function auditMapPackage({ manifest, loadGeoJson }) {
  const issues = [];
  const scopes = manifest.listScopes();

  for (const scope of scopes) {
    if (!scope.publishable) {
      issues.push({ scopeAdcode: scope.scopeAdcode, code: 'not-publishable' });
    }
    const geoJson = await loadGeoJson(scope);
    if (!geoJson) {
      issues.push({ scopeAdcode: scope.scopeAdcode, code: 'missing-file' });
      continue;
    }
    try {
      assertScopeMatchesManifest(geoJson, scope);
    } catch (error) {
      const message = error instanceof MapValidationError ? error.message : String(error);
      issues.push({ scopeAdcode: scope.scopeAdcode, code: 'invalid-map', message });
    }
  }

  return Object.freeze({
    ok: issues.length === 0,
    issues: Object.freeze(issues),
    checkedScopes: scopes.length
  });
}
```

- [ ] **Step 4: 实现 CLI 和脚本入口**

在 `scripts/audit-map-package.mjs` 写入：

```js
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { localPrototypeMapManifest } from '../src/data/localPrototypeMapManifest.js';
import { auditMapPackage } from '../src/map/mapPackageAudit.js';

const strict = process.argv.includes('--require-complete');
const report = await auditMapPackage({
  manifest: localPrototypeMapManifest,
  loadGeoJson: async (scope) => {
    const filePath = path.join(process.cwd(), 'public', scope.path.replace(/^\//, ''));
    try {
      return JSON.parse(await readFile(filePath, 'utf8'));
    } catch (error) {
      if (error?.code === 'ENOENT') return null;
      return { type: 'invalid-json', features: null };
    }
  }
});

console.log(`已检查 ${report.checkedScopes} 个地图范围。`);
for (const issue of report.issues) {
  console.log(`${issue.scopeAdcode}: ${issue.code}${issue.message ? ` - ${issue.message}` : ''}`);
}
console.log(report.ok ? '地图数据包审计通过。' : `地图数据包存在 ${report.issues.length} 个问题。`);

if (strict && !report.ok) process.exitCode = 1;
```

在 `package.json` scripts 增加：

```json
"audit:maps": "node scripts/audit-map-package.mjs"
```

- [ ] **Step 5: 写地图入库说明**

`docs/map-data-onboarding.md` 必须明确：

1. 输入数据需要提供者、原始地址、许可、行政冻结日、坐标系和校验和；
2. 未核实数据放在 `public/maps/local-only/`，继续被 Git 忽略；
3. 允许发布的数据放入后续批准的正式目录，并把清单 `publishable` 改为 `true`；
4. 执行 `npm.cmd run audit:maps -- --require-complete`；
5. 严格审计通过前不能声称全国地图数据完整。

- [ ] **Step 6: 运行专项测试和当前数据审计**

Run: `npx.cmd vitest run tests/map/mapPackageAudit.test.js`

Expected: PASS。

Run: `npm.cmd run audit:maps`

Expected: 命令退出码为 0，并准确列出当前清单中缺失的地图文件和不可发布条目；全国行政索引尚未入库的范围由后续数据计划扩充清单后再审计。

- [ ] **Step 7: 提交任务 2**

```powershell
git add src/map/mapPackageAudit.js scripts/audit-map-package.mjs tests/map/mapPackageAudit.test.js docs/map-data-onboarding.md package.json
git commit -m "feat: audit hierarchical map data packages"
```

---

### Task 3: 取消温度柱并统一轻微 3D 厚度

**Files:**
- Modify: `src/map/ThreeMapRenderer.js`
- Modify: `src/app/createTemperatureMapApp.js`
- Modify: `src/weather/temperatureMetrics.js`
- Modify: `tests/map/rendererContract.test.js`
- Modify: `tests/weather/temperatureMetrics.test.js`

**Interfaces:**
- Renderer region 输入移除业务字段 `height`，保留 `adcode`、`color`、`selected`。
- `createRegionMesh({ shape, adcode, color, interactive })` 始终使用 `BASE_REGION_DEPTH = 0.18`。
- `setSelection(adcode)` 继续只使用 `SELECTED_OFFSET` 改变选中网格 Y 轴位置。

- [ ] **Step 1: 把渲染器契约改成统一深度**

在 `tests/map/rendererContract.test.js` 删除“非有限 height 被拒绝”的断言，新增：

```js
it('uses the same shallow depth for hot and cold regions', () => {
  const renderer = Object.assign(Object.create(ThreeMapRenderer.prototype), {
    renderer: { shadowMap: { enabled: true } }
  });
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(4, 0);
  shape.lineTo(4, 3);
  shape.lineTo(0, 3);

  const hot = renderer.createRegionMesh({
    shape,
    adcode: '460000',
    color: '#dd4b39',
    interactive: true
  });
  const cold = renderer.createRegionMesh({
    shape,
    adcode: '110000',
    color: '#2878c8',
    interactive: true
  });
  hot.geometry.computeBoundingBox();
  cold.geometry.computeBoundingBox();

  expect(hot.geometry.boundingBox.max.z).toBeCloseTo(0.18, 5);
  expect(cold.geometry.boundingBox.max.z).toBeCloseTo(0.18, 5);
});
```

把 tiny MultiPolygon 测试改为断言所有成员调用 `createRegionMesh` 时都不再携带 `height`。

- [ ] **Step 2: 运行并确认旧温度高度行为导致失败**

Run: `npx.cmd vitest run tests/map/rendererContract.test.js`

Expected: FAIL，热区深度仍为 `0.25 + height` 或接口仍要求 `height`。

- [ ] **Step 3: 实现统一地图厚度**

在 `ThreeMapRenderer.js` 定义：

```js
const BASE_REGION_DEPTH = 0.18;
```

`setScope()` 不再计算 shape 面积或调整温度挤出，调用：

```js
const meshes = shapes.map((shape) => this.createRegionMesh({
  shape,
  adcode,
  color: region?.color ?? BACKGROUND_COLOR,
  interactive
}));
```

`createRegionMesh()` 固定：

```js
const geometry = new THREE.ExtrudeGeometry(shape, {
  depth: BASE_REGION_DEPTH,
  bevelEnabled: false
});
```

顶部边界位置使用 `BASE_REGION_DEPTH + 0.002`。保留当前只在顶面绘制边界、桌面阴影恢复和接近俯视相机的实现。

- [ ] **Step 4: 从应用视图模型移除高度**

在 `createTemperatureMapApp.js` 的 `buildScope()` 中删除：

```js
height: getRelativeTemperatureHeight(displayTemperature, minimum, maximum)
```

删除不再使用的 `minimum`、`maximum` 和 `getRelativeTemperatureHeight` 导入。颜色继续通过 `getTemperatureColor(displayTemperature)` 计算。

从 `temperatureMetrics.js` 删除 `getRelativeTemperatureHeight()`，并从对应测试删除高度归一化用例。保留温度舍入、颜色、聚合和排名测试。

- [ ] **Step 5: 运行渲染和温度专项测试**

Run: `npx.cmd vitest run tests/map/rendererContract.test.js tests/weather/temperatureMetrics.test.js`

Expected: PASS，且 renderer contract 不再出现业务 `height` 字段。

- [ ] **Step 6: 提交任务 3**

```powershell
git add src/map/ThreeMapRenderer.js src/app/createTemperatureMapApp.js src/weather/temperatureMetrics.js tests/map/rendererContract.test.js tests/weather/temperatureMetrics.test.js
git commit -m "feat: render uniform shallow administrative maps"
```

---

### Task 4: 定义稳定的天气快照接口

**Files:**
- Create: `src/weather/weatherSnapshot.js`
- Create: `tests/weather/weatherSnapshot.test.js`
- Modify: `src/data/fixtures/weatherFixture.js`
- Modify: `tests/weather/temperatureMetrics.test.js`

**Interfaces:**
- Produces: `normalizeWeatherSnapshot(record) -> frozen WeatherSnapshot`。
- `WeatherSnapshot` 字段为 `adcode`、`temperature`、`condition`、`feelsLike`、`high`、`low`、`humidity`、`windDirection`、`windLevel`、`observedAt`、`source`、`status`、`freshness`、`validAt`、`fetchedAt`。
- Consumes: 现有固定天气记录。

- [ ] **Step 1: 写天气快照失败测试**

在 `tests/weather/weatherSnapshot.test.js` 写入：

```js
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
```

- [ ] **Step 2: 运行并确认模块缺失**

Run: `npx.cmd vitest run tests/weather/weatherSnapshot.test.js`

Expected: FAIL，错误包含 `Failed to resolve import "../../src/weather/weatherSnapshot.js"`。

- [ ] **Step 3: 实现天气快照标准化**

在 `src/weather/weatherSnapshot.js` 写入：

```js
const NUMERIC_FIELDS = ['temperature', 'feelsLike', 'high', 'low', 'humidity'];
const TEXT_FIELDS = ['condition', 'windDirection', 'windLevel', 'observedAt', 'source'];
const VALID_STATUSES = new Set(['available', 'stale', 'missing', 'error']);

export function normalizeWeatherSnapshot(record) {
  const snapshot = { adcode: String(record.adcode) };
  for (const field of NUMERIC_FIELDS) {
    snapshot[field] = Number.isFinite(record[field]) ? record[field] : null;
  }
  for (const field of TEXT_FIELDS) {
    snapshot[field] = typeof record[field] === 'string' && record[field].trim()
      ? record[field].trim()
      : null;
  }
  const inferredStatus = snapshot.temperature === null ? 'missing' : 'available';
  snapshot.status = VALID_STATUSES.has(record.status) ? record.status : inferredStatus;
  snapshot.freshness = record.freshness ?? 'fresh';
  snapshot.validAt = record.validAt ?? snapshot.observedAt;
  snapshot.fetchedAt = record.fetchedAt ?? snapshot.observedAt;
  return Object.freeze(snapshot);
}
```

- [ ] **Step 4: 扩展固定样例**

修改 `weatherFixture.js`，导入 `normalizeWeatherSnapshot` 并使用以下固定对象。澳门记录故意只提供温度，用于验证可选字段缺失时显示“暂无数据”；其他记录覆盖晴、多云和小雨，所有时间固定为 `2026-07-17T12:00:00+08:00`。

```js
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
```

导出值通过 `normalizeWeatherSnapshot()` 创建：

```js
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
```

- [ ] **Step 5: 运行天气测试**

Run: `npx.cmd vitest run tests/weather/weatherSnapshot.test.js tests/weather/temperatureMetrics.test.js`

Expected: PASS，旧聚合规则仍使用 `temperature`、`freshness` 和时间字段正常工作。

- [ ] **Step 6: 提交任务 4**

```powershell
git add src/weather/weatherSnapshot.js src/data/fixtures/weatherFixture.js tests/weather/weatherSnapshot.test.js tests/weather/temperatureMetrics.test.js
git commit -m "feat: define weather snapshot contract"
```

---

### Task 5: 在详情面板显示天气字段而不是柱高说明

**Files:**
- Modify: `src/app/createTemperatureMapApp.js`
- Modify: `src/ui/mapDashboard.js`
- Modify: `src/styles.css`
- Modify: `tests/e2e/china-temperature-map.spec.js`

**Interfaces:**
- Consumes: Task 4 的 `WeatherSnapshot`。
- `buildRegionAggregate(node)` 产生 `weather` 字段，值为该节点直接快照或 `null`。
- Dashboard model 增加 `detailWeather`，不直接读取全局 fixture。

- [ ] **Step 1: 写面板浏览器失败测试**

在 `china-temperature-map.spec.js` 的“全国选择广东”之后新增独立测试：

```js
test('选择天河后显示完整测试天气字段和来源', async ({ page }) => {
  await openFixtureApp(page);
  await page.getByRole('button', { name: '搜索地区' }).click();
  await page.getByRole('searchbox', { name: '搜索省、市或区县' }).fill('天河区');
  await page.locator('[data-search-result="440106"]').click();

  const detail = page.locator('.region-detail');
  await expect(detail).toContainText('31.2°C');
  await expect(detail).toContainText('多云');
  await expect(detail).toContainText('体感温度');
  await expect(detail).toContainText('湿度');
  await expect(detail).toContainText('风向与风力');
  await expect(detail).toContainText('模型估算测试数据');
  await expect(page.locator('.data-notes')).toContainText('测试专用，不可发布');
});

test('天气可选字段缺失时显示暂无数据而不泄露程序值', async ({ page }) => {
  await openFixtureApp(page);
  await page.locator('[data-region-select="820000"]').click();

  const detail = page.locator('.region-detail');
  await expect(detail).toContainText('31.0°C');
  await expect(detail).toContainText('暂无数据');
  await expect(detail).not.toContainText(/undefined|null|NaN/);
});
```

- [ ] **Step 2: 运行桌面专项测试并确认字段缺失**

Run: `node scripts/run-e2e.mjs tests/e2e/china-temperature-map.spec.js --project=desktop --grep 选择天河后显示完整测试天气字段`

Expected: FAIL，详情面板缺少天气状况、体感温度、湿度或风力。

- [ ] **Step 3: 把直接天气快照放入地区视图模型**

在 `buildRegionAggregate(node)` 返回对象中增加：

```js
weather: weatherByAdcode[node.adcode] ?? null
```

在 `render()` 的 dashboard model 中增加：

```js
detailWeather: regions.find((region) => region.adcode === state.selectedAdcode)?.weather ?? null
```

全国概览未选中时 `detailWeather` 必须为 `null`，不能把最热地区的天气冒充全国天气。

- [ ] **Step 4: 渲染天气字段**

在 `mapDashboard.js` 增加纯格式化函数：

```js
function formatWeatherValue(value, suffix = '') {
  if (value === null || value === undefined || value === '') return '暂无数据';
  return `${value}${suffix}`;
}

function renderWeatherGrid(weather) {
  const source = weather?.source === 'fixture'
    ? WEATHER_FIXTURE_LABEL
    : formatWeatherValue(weather?.source);
  const highLow = Number.isFinite(weather?.high) && Number.isFinite(weather?.low)
    ? `${weather.high}°C / ${weather.low}°C`
    : '暂无数据';
  const wind = weather?.windDirection && weather?.windLevel
    ? `${weather.windDirection} ${weather.windLevel}`
    : '暂无数据';

  return `
    <dl class="weather-grid" aria-label="所选地区天气">
      ${weatherItem('当前温度', formatWeatherValue(weather?.temperature, '°C'))}
      ${weatherItem('天气状况', formatWeatherValue(weather?.condition))}
      ${weatherItem('体感温度', formatWeatherValue(weather?.feelsLike, '°C'))}
      ${weatherItem('今日高 / 低', highLow)}
      ${weatherItem('湿度', formatWeatherValue(weather?.humidity, '%'))}
      ${weatherItem('风向与风力', wind)}
      ${weatherItem('更新时间', formatWeatherValue(weather?.observedAt))}
      ${weatherItem('数据来源', source)}
    </dl>
  `;
}

function weatherItem(label, value) {
  return `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
}

function formatMapLicense(provenance) {
  if (provenance?.publishable) return provenance.license;
  if (provenance?.mode === 'fixture') return '测试专用，不可发布';
  return '来源或许可未核实，不可发布';
}
```

详情指标固定渲染：当前温度、天气状况、体感温度、今日高低温、湿度、风向与风力、更新时间和数据来源。温度使用 `°C`，湿度使用 `%`；来源为 fixture 时显示 `WEATHER_FIXTURE_LABEL`。现有 `.data-notes` 同时显示 `model.provenance.version`、`crs` 和 `formatMapLicense(model.provenance)`，不能只显示“本地地图文件”而隐去未核实状态。

将原来的“计算说明”保留在数据口径区，不再放在主要天气指标中。

- [ ] **Step 5: 调整响应式样式**

在 `styles.css` 增加以下无额外外框的两列指标网格；它位于现有 `.region-detail` 中，不形成卡片套卡片：

```css
.weather-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 14px 0 0;
  border-top: 1px solid var(--border);
  border-left: 1px solid var(--border);
}

.weather-grid > div {
  min-width: 0;
  padding: 10px;
  border-right: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}

.weather-grid dt,
.weather-grid dd {
  overflow-wrap: anywhere;
}

.weather-grid dt {
  color: var(--text-muted);
  font-size: 12px;
}

.weather-grid dd {
  margin: 4px 0 0;
  font-weight: 700;
}
```

- [ ] **Step 6: 运行天气面板专项测试**

Run: `node scripts/run-e2e.mjs tests/e2e/china-temperature-map.spec.js --project=desktop --grep 天气字段`

Expected: PASS。

- [ ] **Step 7: 提交任务 5**

```powershell
git add src/app/createTemperatureMapApp.js src/ui/mapDashboard.js src/styles.css tests/e2e/china-temperature-map.spec.js
git commit -m "feat: show regional weather snapshots"
```

---

### Task 6: 区分用户地图与测试地图并保持原子下钻

**Files:**
- Modify: `src/main.js`
- Modify: `src/app/createTemperatureMapApp.js`
- Modify: `src/map/mapRepository.js`
- Modify: `tests/e2e/china-temperature-map.spec.js`

**Interfaces:**
- Consumes: Task 1 的 `mapManifestFixture`、`localPrototypeMapManifest` 和 `allowFixtureFallback`。
- 测试 URL 使用 `?fixtures=1` 明确启用测试地图。
- 用户 URL `/` 不启用 fixture fallback；地图缺失时显示错误并保留已提交范围。

- [ ] **Step 1: 写用户模式拒绝测试矩形的失败测试**

在 E2E 文件新增：

```js
test('用户模式缺少子地图时保留全国地图而不显示合成矩形', async ({ page }) => {
  await page.route('**/maps/local-only/*.json', (route) => {
    if (route.request().url().endsWith('/100000.json')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mapFixtures['100000'])
      });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');
  await page.locator('[data-region-select="440000"]').click();
  await page.locator('[data-region-drill="440000"]').click();

  await expect(page.getByRole('alert')).toContainText('广东省地图加载失败');
  await expectCommittedPath(page, ROOT_PATH);
  await expect.poll(async () => (await getState(page)).currentScope.adcode).toBe('100000');
  await expect(page.locator('.data-notes')).not.toContainText('合成测试地图');
});
```

- [ ] **Step 2: 运行并确认用户模式仍自动降级**

Run: `node scripts/run-e2e.mjs tests/e2e/china-temperature-map.spec.js --project=desktop --grep 用户模式缺少子地图`

Expected: FAIL，旧代码进入 `fixture:440000` 或错误的 committed path。

- [ ] **Step 3: 只在显式测试开关下允许 fixture**

在 `main.js` 使用：

```js
import { mapManifestFixture } from './data/fixtures/mapManifestFixture.js';
import { localPrototypeMapManifest } from './data/localPrototypeMapManifest.js';

const fixtureMode = import.meta.env.DEV
  && new URLSearchParams(window.location.search).get('fixtures') === '1';
const mapRepository = createMapRepository({
  fixtures: mapFixtures,
  manifest: fixtureMode ? mapManifestFixture : localPrototypeMapManifest,
  allowFixtureFallback: fixtureMode
});
```

后续真实地图清单接入时将 `manifest` 替换为合规清单；本任务不把本机地图自动标记为可发布。

修改 `openFixtureApp()`：

```js
await page.goto('/?fixtures=1');
```

所有明确验证 clean checkout fixture 的测试也使用该 URL。用户模式测试继续访问 `/`。

- [ ] **Step 4: 加固导航提交断言**

在现有下钻测试中补充：

```js
await drillInto(page, '440000', GUANGDONG_PATH);
await expect(page.locator('[data-region-select="440000"]')).toHaveCount(0);
await expect(page.locator('[data-region-select="440100"]')).toBeVisible();
await expect(page.getByRole('navigation', { name: '行政区面包屑' }).getByRole('button'))
  .toHaveText(['全国', '广东']);
await page.locator('[data-region-drill="440100"]').click();
await expectCommittedPath(page, GUANGZHOU_PATH);
await expect(page.locator('[data-region-select="440100"]')).toHaveCount(0);
await expect(page.locator('[data-region-select="440106"]')).toBeVisible();
await expect(page.locator('[data-region-drill="440106"]')).toHaveCount(0);
```

- [ ] **Step 5: 运行导航专项测试**

Run: `node scripts/run-e2e.mjs tests/e2e/china-temperature-map.spec.js --project=desktop --grep "用户模式|逐层下钻|搜索天河"`

Expected: PASS。

- [ ] **Step 6: 提交任务 6**

```powershell
git add src/main.js src/app/createTemperatureMapApp.js src/map/mapRepository.js tests/e2e/china-temperature-map.spec.js
git commit -m "feat: separate product and fixture map modes"
```

---

### Task 7: 完成全流程、无障碍和视觉回归

**Files:**
- Modify: `tests/e2e/china-temperature-map.spec.js`
- Modify: `src/ui/mapDashboard.js`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: 前六个任务的最终地图、导航和天气模型。
- Produces: 全国到广东到广州到天河的完整浏览器验收，以及四视口视觉约束。

- [ ] **Step 1: 增加完整产品流程测试**

新增以下完整流程测试：

```js
test('先查看天气再逐层进入广东、广州和天河', async ({ page }) => {
  test.slow();
  await openFixtureApp(page);
  await page.locator('[data-region-select="440000"]').click();
  await expect(page.locator('#detail-title')).toHaveText('广东省');
  await expectCommittedPath(page, ROOT_PATH);

  await page.locator('[data-region-drill="440000"]').click();
  await expectCommittedPath(page, GUANGDONG_PATH);
  await expect(page.locator('[data-region-select="440100"]')).toBeVisible();

  await page.locator('[data-region-select="440100"]').click();
  await expect(page.locator('#detail-title')).toHaveText('广州市');
  await page.locator('[data-region-drill="440100"]').click();
  await expectCommittedPath(page, GUANGZHOU_PATH);

  await page.locator('[data-region-select="440106"]').click();
  await expect(page.locator('#detail-title')).toHaveText('天河区');
  await expect(page.locator('[data-region-drill="440106"]')).toHaveCount(0);
  await expect(page.locator('.region-detail')).toContainText('31.2°C');
});
```

- [ ] **Step 2: 增加统一厚度和选中反馈诊断**

在渲染器 `getDiagnostics()` 增加只读字段：

```js
baseRegionDepth: BASE_REGION_DEPTH,
selectedOffset: SELECTED_OFFSET
```

E2E 断言：

```js
const diagnostics = (await getState(page)).renderer;
expect(diagnostics.baseRegionDepth).toBe(0.18);
expect(diagnostics.selectedOffset).toBeLessThanOrEqual(0.22);
```

诊断接口不能暴露 Three.js 对象、材质或可变数组。

- [ ] **Step 3: 增加加载状态视觉约束**

增加以下测试，使用现有 `captureIsolatedCanvasMetrics()` 检查真实像素：

```js
test('进入广东加载期间保留全国地图像素并禁用巡游', async ({ page }) => {
  await page.addInitScript(() => {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = (input, init = {}) => {
      const url = typeof input === 'string' ? input : input.url;
      if (!url.endsWith('/maps/local-only/440000.json')) return nativeFetch(input, init);
      const initWithoutSignal = { ...init };
      delete initWithoutSignal.signal;
      return new Promise((resolve, reject) => {
        window.__releaseGuangdongMap = async () => {
          try {
            resolve(await nativeFetch(input, initWithoutSignal));
          } catch (error) {
            reject(error);
          }
        };
      });
    };
  });
  await openFixtureApp(page);
  await page.locator('[data-region-drill="440000"]').click();
  await expect.poll(async () => (await getState(page)).pendingPath).toEqual(GUANGDONG_PATH);

  const metrics = await captureIsolatedCanvasMetrics(page);
  expect(metrics.nonBackgroundPixels).toBeGreaterThan(500);
  await expectCommittedPath(page, ROOT_PATH);
  await expect(page.getByRole('button', { name: '自动巡游' })).toBeDisabled();
  await expect(page.getByRole('status')).toContainText('广东省');

  await page.evaluate(() => window.__releaseGuangdongMap());
  await expectCommittedPath(page, GUANGDONG_PATH);
});
```

- [ ] **Step 4: 扩展四视口布局检查**

在现有四视口布局测试中增加：

```js
const layout = await page.evaluate(() => ({
  viewportWidth: window.innerWidth,
  documentWidth: document.documentElement.scrollWidth,
  canvas: document.querySelector('canvas').getBoundingClientRect().toJSON(),
  weatherOverflow: [...document.querySelectorAll('.weather-grid dt, .weather-grid dd')]
    .some((node) => node.scrollWidth > node.clientWidth)
}));

expect(layout.documentWidth).toBe(layout.viewportWidth);
expect(layout.canvas.width).toBe(layout.viewportWidth);
expect(layout.weatherOverflow).toBe(false);
await expectVisibleControlsAtLeast44(page, '分层地图天气详情');
```

继续保留已有 topbar、breadcrumbs、legend、details 的矩形交叉检测；手机详情折叠测试必须断言折叠后 canvas 中心点仍由 canvas 接收，而不是被详情层覆盖。

- [ ] **Step 5: 运行 E2E 全文件**

Run: `node scripts/run-e2e.mjs tests/e2e/china-temperature-map.spec.js`

Expected: 所有四个 Playwright 项目通过，无 pageerror。

- [ ] **Step 6: 提交任务 7**

```powershell
git add src/map/ThreeMapRenderer.js src/ui/mapDashboard.js src/styles.css tests/e2e/china-temperature-map.spec.js
git commit -m "test: cover map-style administrative drilldown"
```

---

### Task 8: 全量验证、真实地图视觉检查和阶段交付说明

**Files:**
- Modify: `README.md`
- Modify: `public/maps/README.md`
- Modify: `docs/superpowers/specs/2026-07-17-hierarchical-temperature-map-drilldown-design.md` only if implementation revealed a confirmed discrepancy

**Interfaces:**
- Consumes: 全部运行时代码、测试、地图审计报告。
- Produces: 可复现验证记录和明确的“引擎完成/全国数据未完成”边界。

- [ ] **Step 1: 更新项目说明**

README 必须说明：

- 用户先选择地区，再点击“进入下一级”；
- 温度通过颜色而不是柱高表达；
- `?fixtures=1` 只用于本机开发和自动化测试；
- `npm.cmd run audit:maps -- --require-complete` 是当前地图清单的严格门禁；只有后续全国行政索引也通过覆盖审计，才能声称全国地图数据完整；
- 固定天气是测试数据，实时天气尚未接入；
- 当前缺失的合规地图范围必须链接到审计报告生成命令，不写模糊的“以后补充”。

- [ ] **Step 2: 检查仓库卫生**

Run: `git check-ignore -v public/maps/local-only/100000.json`

Expected: 输出 `.gitignore` 规则，证明本机来源未核实地图仍被忽略。

Run: `git status --short`

Expected: 不出现 `public/maps/local-only/`、`dist/`、截图、`debug.log` 或 Playwright 输出。

Run: `rg -n "test\.(only|skip)|describe\.(only|skip)|it\.(only|skip)" tests src`

Expected: 无输出。

- [ ] **Step 3: 运行完整验证**

Run: `npm.cmd test`

Expected: 全部 Vitest、生产构建以及 desktop、tablet、mobile、narrow-mobile E2E 通过。允许记录 Three.js 主包超过 500 kB 的现有构建警告，但不得把警告描述为测试失败。

- [ ] **Step 4: 运行地图数据审计**

Run: `npm.cmd run audit:maps`

Expected: 当前可用范围全部经过几何和清单检查，缺失与不可发布范围逐条列出。

Run: `npm.cmd run audit:maps -- --require-complete`

Expected before approved national package: 非零退出并列出缺口。这是数据入库工作尚未完成的准确门禁，不允许通过关闭严格模式掩盖。

Expected after approved national package and national administrative index: 退出码 0，并且后续全国索引覆盖测试同时通过，随后才能声称全国行政地图数据完整。

- [ ] **Step 5: 使用本机真实地图做视觉检查**

启动：

```powershell
npm.cmd run dev -- --port 5173 --strictPort
```

使用 Playwright 在 `1440x920` 和 `393x852` 截图，检查：

- 中国轮廓清晰且主体不被面板遮挡；
- 行政边界只在顶面；
- 所有未选中板块厚度一致；
- 选中板块只有轻微抬高；
- 下钻失败时原地图仍在；
- 控制台没有 pageerror。

- [ ] **Step 6: 最终复审差异**

Run: `git diff --check`

Expected: 无输出。

检查从本计划开始提交到 HEAD 的完整 diff，重点复核：地图测试模式是否可能在用户 URL 被开启、清单覆盖校验是否允许额外节点、天气缺失字段是否被伪造、下钻失败是否改写 committed path。

- [ ] **Step 7: 提交任务 8**

```powershell
git add README.md public/maps/README.md docs/superpowers/specs/2026-07-17-hierarchical-temperature-map-drilldown-design.md
git commit -m "docs: document hierarchical map drilldown delivery"
```

如果设计文档没有实际差异，不要为了制造提交而修改它；只提交真正变化的 README 文件。

## Nationwide Data Follow-up Gate

本计划完成后，如果严格地图审计仍失败，下一份计划必须只处理“全国行政索引与合规 GeoJSON 数据包入库”，包括来源审批、转换、清单生成、校验和、文件体积预算和发布审图要求。该工作不能与实时天气接入混在同一计划中。
