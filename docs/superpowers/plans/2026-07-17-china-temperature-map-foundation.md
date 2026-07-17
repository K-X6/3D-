# 中国温度地图基础版实施计划

> **执行要求：** 必须使用 `superpowers:subagent-driven-development`（推荐）或 `superpowers:executing-plans` 技能，按任务逐项实施；使用复选框 `- [ ]` 记录进度。

**目标：** 将模拟城市仪表盘替换为由固定样例数据驱动、可以自动测试的中国温度地图纵向切片。它使用 Three.js 渲染行政区 GeoJSON，支持有代表性的下钻路径，也可以读取只保存在本机的全国边界文件，但不能把来源未核实的地图数据提交到 Git。

**架构：** 使用纯逻辑模块管理行政区树、温度计算和导航状态。地图仓库优先加载本机 GeoJSON，不存在时返回已提交的合成测试地图；`ThreeMapRenderer` 只接收经过校验的 GeoJSON 和视图模型。应用控制器是导航状态的唯一管理者，仪表盘只负责显示和上报用户操作。

**技术栈：** Vite 5、原生 JavaScript 模块、Three.js 0.166、d3-geo 3.1、Lucide 网页图标、Vitest 1.6、Playwright 1.45。

## 全局约束

- 第一阶段继续使用 Vite、Three.js 和原生 JavaScript。
- 本计划使用可重复的固定天气样例，并明确标注“模型估算测试数据”；Open-Meteo 实时数据放到下一份天气计划。
- 最细只显示区县，不包含乡镇、街道和社区。
- 行政层级必须允许不同深度，并支持省直辖的区县级叶子节点。
- 天气代表点统一使用 WGS84；地图几何坐标保留数据源声明的坐标系。
- 温度先四舍五入到一位小数，再用于颜色、排名和显示。
- 固定色阶：低于 -10℃ 深蓝；-10℃ 至低于 0℃ 蓝；0℃ 至低于 10℃ 青；10℃ 至低于 20℃ 绿；20℃ 至低于 28℃ 黄；28℃ 至低于 35℃ 橙；35℃ 及以上红；缺失数据使用中性灰。
- 普通控件至少 44px；面积过小的地图区域通过命中容差和等价的 DOM 行政区列表操作。
- 运行时导航状态包含 `committedPath`、`pendingPath`、`navigationId`、`selectedAdcode`、相机历史、焦点目标和局部错误。
- 不得撤销无关文件和用户已有修改。
- 未核实来源的 GeoJSON 只能放在 `public/maps/local-only`，并且必须被 Git 忽略。

---

## 计划边界

完整设计包含多个相对独立的系统，因此拆成四份计划：

1. **本计划：** 测试基础设施、行政区领域模型、固定温度样例、地图仓库、Three.js 地图渲染器、导航外壳、仪表盘和有代表性的浏览器测试。
2. **全国数据计划：** 导入有许可和版本记录的省、市、区县数据，校验清单，并补齐特殊行政区路由。
3. **实时天气计划：** Open-Meteo 适配器、分批请求、IndexedDB 缓存、新鲜度、部分失败快照和竞态保护。
4. **发布加固计划：** SVG 降级、真实设备性能预算、WebGL 上下文恢复、无障碍审计和公开发布合规门禁。

现有模拟建筑被交互式地图外壳替换，并且所有已提交测试通过时，本计划才算完成。本阶段不宣称全国数据已经完整，也不宣称已经满足公开发布条件。

## 计划文件结构

- `src/admin/administrativeTree.js`：经过校验、支持不同深度的行政区索引和路径查询。
- `src/data/fixtures/administrativeFixture.js`：有代表性的省、直辖市、省直辖区县级城市、地级市和区县节点。
- `src/data/fixtures/mapFixtures.js`：测试和本机地图缺失时使用的合成 GeoJSON。
- `src/data/fixtures/weatherFixture.js`：可重复、格式统一的温度记录。
- `src/weather/temperatureMetrics.js`：四舍五入、固定色阶、聚合、排名和摘要规则。
- `src/map/mapRepository.js`：优先读取本机 GeoJSON，校验后才能使用合成地图降级。
- `src/map/geoGeometry.js`：d3-geo 投影以及 Polygon/MultiPolygon 到 Three.js 形状的转换。
- `src/map/ThreeMapRenderer.js`：地图场景、点击拾取、相机、选择、诊断和资源释放。
- `src/state/mapState.js`：纯导航状态归约器和动作构造器。
- `src/ui/mapDashboard.js`：只负责显示的仪表盘和 DOM 行政区列表控件。
- `src/app/createTemperatureMapApp.js`：异步编排和原子导航提交。
- `src/main.js`：最小化的应用组装入口。
- `tests/admin/administrativeTree.test.js`：层级和特殊路径测试。
- `tests/weather/temperatureMetrics.test.js`：温度语义测试。
- `tests/map/mapRepository.test.js`：地图加载和校验测试。
- `tests/map/geoGeometry.test.js`：投影、孔洞和 MultiPolygon 测试。
- `tests/state/mapState.test.js`：导航原子性和过期动作测试。
- `tests/e2e/china-temperature-map.spec.js`：可见地图和完整操作流程测试。

---

### 任务 1：让测试启动不再依赖页面标题

**文件：**
- 新建：`scripts/server-readiness.mjs`
- 新建：`tests/scripts/server-readiness.test.js`
- 修改：`scripts/run-e2e.mjs`
- 修改：`package.json`
- 修改：`src/main.js`
- 修改：`tests/e2e/city-heatmap.spec.js`

**接口：**
- 提供：`isServerReady({ statusCode }) -> boolean`。
- 提供：`#app[data-app-ready="true"]`，作为浏览器运行时就绪标记。

- [ ] **步骤 1：先编写失败的服务器就绪测试**

~~~js
import { describe, expect, it } from 'vitest';
import { isServerReady } from '../../scripts/server-readiness.mjs';

describe('server readiness', () => {
  it('depends on HTTP success instead of page title text', () => {
    expect(isServerReady({ statusCode: 200 })).toBe(true);
    expect(isServerReady({ statusCode: 503 })).toBe(false);
  });
});
~~~

- [ ] **步骤 2：扩大单元测试范围并确认测试先失败**

修改 `package.json`：

~~~json
"test:unit": "vitest run"
~~~

运行：`npm run test:unit`

预期：失败，因为 `scripts/server-readiness.mjs` 尚不存在。

- [ ] **步骤 3：添加就绪判断函数**

~~~js
export function isServerReady({ statusCode }) {
  return statusCode === 200;
}
~~~

- [ ] **步骤 4：在端到端测试启动器中使用该函数**

从 `./server-readiness.mjs` 导入 `isServerReady`，并用下面代码替换旧的正文标题判断：

~~~js
if (isServerReady({ statusCode: response.statusCode })) {
  response.resume();
  resolve();
  return;
}
response.resume();
setTimeout(check, 250);
~~~

删除正文缓存逻辑，并删除 `waitForServer` 中所有对“3D 城市热力可视化”的引用。

- [ ] **步骤 5：添加运行时就绪标记**

在当前 `main.js` 启动流程末尾、`render()` 之后添加：

~~~js
app.dataset.appReady = 'true';
~~~

在现有第一个浏览器测试的 `page.goto('/')` 后立即添加断言：

~~~js
await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');
~~~

- [ ] **步骤 6：运行当前完整测试套件**

运行：`npm test`

预期：单元测试、生产构建、桌面端和移动端端到端测试全部通过。

- [ ] **步骤 7：提交**

~~~bash
git add package.json scripts/server-readiness.mjs scripts/run-e2e.mjs src/main.js tests/scripts/server-readiness.test.js tests/e2e/city-heatmap.spec.js
git commit -m "test: make app readiness title independent"
~~~

---

### 任务 2：添加支持不同深度的行政区树

**文件：**
- 新建：`src/admin/administrativeTree.js`
- 新建：`src/data/fixtures/administrativeFixture.js`
- 新建：`tests/admin/administrativeTree.test.js`

**接口：**
- 提供：`createAdministrativeTree(nodes) -> AdministrativeTree`。
- 提供：`tree.getNode(adcode)`、`tree.getChildren(adcode)`、`tree.getPath(adcode)`、`tree.canDrillDown(adcode)`、`tree.search(query)`、`tree.getRoot()`。
- 节点结构：`{ adcode, name, shortName, type, parentAdcode, isLeaf, representativePoint }`。

- [ ] **步骤 1：先编写失败的层级测试**

~~~js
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
~~~

- [ ] **步骤 2：运行测试并确认先失败**

运行：`npx vitest run tests/admin/administrativeTree.test.js`

预期：失败，因为样例数据和行政区树模块尚不存在。

- [ ] **步骤 3：添加有代表性的行政区样例**

严格按照以下路径创建节点：

~~~js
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
~~~

- [ ] **步骤 4：实现行政区树**

`createAdministrativeTree` 必须：

1. 只允许一个 `parentAdcode` 为 `null` 的根节点。
2. 把所有行政区代码统一为字符串。
3. 拒绝重复代码。
4. 拒绝父节点缺失的节点。
5. 按输入顺序建立子节点列表。
6. 冻结返回的节点数组。
7. 解析路径时检测父级循环。
8. 将 `canDrillDown` 定义为 `!node.isLeaf && getChildren(adcode).length > 0`。
9. `search` 对去除首尾空白后的查询匹配 `adcode`、`name` 和 `shortName`，按输入顺序最多返回 20 个 `{ ...node, pathLabel }` 结果；空查询返回空数组。

返回一个冻结对象，并提供上面列出的全部接口。

- [ ] **步骤 5：运行专项测试和全部单元测试**

运行：`npx vitest run tests/admin/administrativeTree.test.js`

预期：通过。

运行：`npm run test:unit`

预期：全部单元测试通过。

- [ ] **步骤 6：提交**

~~~bash
git add src/admin/administrativeTree.js src/data/fixtures/administrativeFixture.js tests/admin/administrativeTree.test.js
git commit -m "feat: add variable-depth administrative tree"
~~~

---

### 任务 3：添加温度规则和固定天气样例

**文件：**
- 新建：`src/weather/temperatureMetrics.js`
- 新建：`src/data/fixtures/weatherFixture.js`
- 新建：`tests/weather/temperatureMetrics.test.js`

**接口：**
- 提供：`roundTemperature(value) -> number | null`。
- 提供：`getTemperatureColor(value) -> 十六进制颜色`。
- 提供：`getRelativeTemperatureHeight(value, minimum, maximum) -> number`。
- 提供：`aggregateTemperature(records, totalSamples) -> 聚合对象`。
- 提供：`summarizeVisibleRegions(regions) -> 摘要对象`。
- 标准记录结构：`{ adcode, temperature, freshness, validAt, fetchedAt, source }`。

- [ ] **步骤 1：先编写失败的温度规则测试**

~~~js
import { describe, expect, it } from 'vitest';
import {
  aggregateTemperature,
  getTemperatureColor,
  getRelativeTemperatureHeight,
  roundTemperature,
  summarizeVisibleRegions
} from '../../src/weather/temperatureMetrics.js';

describe('temperature metrics', () => {
  it('rounds before applying fixed color bands', () => {
    expect(roundTemperature(27.97)).toBe(28);
    expect(getTemperatureColor(27.97)).toBe('#f08a24');
    expect(getTemperatureColor(null)).toBe('#62717d');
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

  it('uses stable adcode ordering for tied rankings', () => {
    const summary = summarizeVisibleRegions([
      { adcode: '2', name: '乙', temperature: 20 },
      { adcode: '1', name: '甲', temperature: 20 }
    ]);
    expect(summary.ranked.map((item) => item.adcode)).toEqual(['1', '2']);
  });

  it('normalizes map height against the visible temperature range', () => {
    expect(getRelativeTemperatureHeight(31.2, 27, 36)).toBeCloseTo(0.3033, 4);
    expect(getRelativeTemperatureHeight(null, 27, 36)).toBe(0);
    expect(getRelativeTemperatureHeight(30, 30, 30)).toBe(0);
  });
});
~~~

- [ ] **步骤 2：运行测试并确认先失败**

运行：`npx vitest run tests/weather/temperatureMetrics.test.js`

预期：失败，因为 `temperatureMetrics.js` 尚不存在。

- [ ] **步骤 3：实现固定计算规则**

使用以下固定色表：

~~~js
export const TEMPERATURE_BANDS = Object.freeze([
  { min: -Infinity, color: '#174a8b' },
  { min: -10, color: '#2878c8' },
  { min: 0, color: '#27b6c7' },
  { min: 10, color: '#43b66e' },
  { min: 20, color: '#d6bd35' },
  { min: 28, color: '#f08a24' },
  { min: 35, color: '#dd4b39' }
]);

export const MISSING_TEMPERATURE_COLOR = '#62717d';
~~~

`roundTemperature` 遇到 `null`、`undefined`、空字符串、`NaN` 或无限值时返回 `null`。`getRelativeTemperatureHeight` 先对所有有限输入四舍五入；缺失值或最大值等于最小值时返回 0；其他情况按 `(value - minimum) / (maximum - minimum) * 0.65` 计算，并限制在 0 到 0.65。`aggregateTemperature` 排除缺失记录，至少需要 `Math.ceil(totalSamples / 2)` 条有效记录，并返回 `validCount`、`totalCount`、`freshCount`、`staleCount`、`earliestValidAt`、`latestValidAt` 和 `temperature`。`summarizeVisibleRegions` 排除缺失或样本不足的地区，返回平均值、最热地区、最冷地区和排序稳定的降序列表。

- [ ] **步骤 4：添加固定样例记录**

将 `weatherFixtureByAdcode` 导出为冻结对象，并严格使用以下样本：

~~~js
{
  '440100': record('440100', 30.0),
  '440106': record('440106', 31.2),
  '110101': record('110101', 27.0),
  '460100': record('460100', 35.0),
  '460200': record('460200', 34.0),
  '469005': record('469005', 36.0),
  '810001': record('810001', 30.0),
  '820000': record('820000', 31.0),
  '710100': record('710100', 29.0)
}
~~~

`record` 将 `freshness` 设为 `fresh`，将 `validAt` 和 `fetchedAt` 设为 `2026-07-17T12:00:00+08:00`，将 `source` 设为 `fixture`。不要为聚合父节点 440000、110000、460000、810000、710000 单独添加记录；它们在全国视图中的数值由直接子节点计算。这组数值会让广东显示橙色、北京显示黄色、海南显示红色。

- [ ] **步骤 5：运行测试**

运行：`npx vitest run tests/weather/temperatureMetrics.test.js`

预期：通过。

运行：`npm run test:unit`

预期：全部单元测试通过。

- [ ] **步骤 6：提交**

~~~bash
git add src/weather/temperatureMetrics.js src/data/fixtures/weatherFixture.js tests/weather/temperatureMetrics.test.js
git commit -m "feat: add temperature metric contracts"
~~~

---

### 任务 4：添加安全的地图仓库和合成测试地图

**文件：**
- 修改：`.gitignore`
- 新建：`public/maps/README.md`
- 新建：`src/data/fixtures/mapFixtures.js`
- 新建：`src/map/mapRepository.js`
- 新建：`tests/map/mapRepository.test.js`
- 只保存在本机并被忽略：`public/maps/local-only/100000.json`

**接口：**
- 提供：`createMapRepository({ fetchImpl, fixtures, baseUrl }) -> { loadScope(adcode, options) }`。
- `loadScope(adcode, { signal }) -> Promise<{ geoJson, provenance }>`。
- `provenance` 结构为 `{ mode: 'local-only' | 'fixture', source: string }`。

- [ ] **步骤 1：先编写失败的地图仓库测试**

必须准确测试以下情况：

1. HTTP 200 且 `FeatureCollection` 有效时，返回本机文件来源。
2. HTTP 404 时，降级到对应的合成测试地图。
3. HTTP 500 时抛出 `MapLoadError`，不能悄悄改用合成地图。
4. `features` 为空、几何类型不支持或缺少 `feature.properties.adcode` 时，抛出 `MapValidationError`。
5. `AbortError` 必须原样重新抛出。

使用返回 `ok`、`status` 和 `json()` 的 `fetch` 替身。再增加一个断言，确认请求带有 `Accept: application/json`，避免 Vite 在文件缺失时把单页应用 HTML 作为 200 响应返回。

- [ ] **步骤 2：运行测试并确认先失败**

运行：`npx vitest run tests/map/mapRepository.test.js`

预期：失败，因为 `mapRepository.js` 尚不存在。

- [ ] **步骤 3：添加合成测试地图**

实现 `rectangleFeature(adcode, name, bounds)` 和 `featureCollection(features)`，并为以下范围创建样例：

- 100000：包含广东、北京、海南、香港、澳门和台湾。
- 440000：包含广州。
- 440100：包含天河。
- 110000：包含东城。
- 460000：同一层包含海口、三亚和省直辖的文昌。
- 810000：包含中西区。
- 710000：包含台北。

每个矩形都必须是有效的闭合 `Polygon` 环，并包含 `properties.adcode`、`properties.name` 和 `properties.center`。这些形状明确属于合成测试几何，绝不能被描述成合规的中国地图。

- [ ] **步骤 4：实现地图仓库校验**

`mapRepository.js` 必须导出 `MapLoadError` 和 `MapValidationError`。`baseUrl` 默认为 `/maps/local-only`。`loadScope` 先使用 `Accept: application/json` 请求 `baseUrl/adcode.json`，只有状态码 404 才允许使用合成地图；200 但正文不是 JSON 时抛出 `MapValidationError`。校验只接受 `Polygon` 和 `MultiPolygon`，要求至少一个 `feature`，并返回内容不被修改的 GeoJSON 对象。

- [ ] **步骤 5：保护只保存在本机的地图文件**

在 `.gitignore` 末尾添加：

~~~gitignore
public/maps/local-only/
~~~

创建 `public/maps/README.md`，说明：

- `local-only` 文件永远不能提交；
- 合成地图保证测试和构建结果可重复；
- 真实地图文件以后必须在全国数据清单中记录来源、许可、坐标系、审核状态和校验和。

- [ ] **步骤 6：放置现有的本机全国地图原型**

在 PowerShell 中运行：

~~~powershell
New-Item -ItemType Directory -Force -Path public\maps\local-only
Copy-Item -LiteralPath .superpowers\brainstorm\16740-1784259123\content\china-provinces.json -Destination public\maps\local-only\100000.json
git check-ignore -v public\maps\local-only\100000.json
~~~

预期：`git check-ignore` 显示新增的 `.gitignore` 规则。不要对该文件执行 `git add`。

- [ ] **步骤 7：运行测试和构建**

运行：`npx vitest run tests/map/mapRepository.test.js`

预期：通过。

运行：`npm run build`

预期：构建通过，且 `git status` 中不出现本机地图文件。

- [ ] **步骤 8：提交**

~~~bash
git add .gitignore public/maps/README.md src/data/fixtures/mapFixtures.js src/map/mapRepository.js tests/map/mapRepository.test.js
git commit -m "feat: add safe map data repository"
~~~

---

### 任务 5：把 GeoJSON 转换成 Three.js 形状

**文件：**
- 修改：`package.json`
- 修改：`package-lock.json`
- 新建：`src/map/geoGeometry.js`
- 新建：`tests/map/geoGeometry.test.js`

**接口：**
- 输入：来自 `mapRepository` 的 GeoJSON `FeatureCollection`。
- 提供：`createMapProjection(geoJson, options) -> 投影函数`。
- 提供：`featureToShapes(feature, projection) -> THREE.Shape[]`。
- 提供：`getFeatureAnchor(feature, projection) -> THREE.Vector2`。

- [ ] **步骤 1：安装成熟的地图投影库和图标库**

运行：`npm install d3-geo@3.1.1 lucide`

预期：`package.json` 和 `package-lock.json` 都包含这两个依赖。

- [ ] **步骤 2：先编写失败的几何转换测试**

测试必须验证：

- 投影后所有样例点都位于宽 18、高 14 的范围内；
- 一个 `Polygon` 返回一个 `Shape`；
- `Polygon` 内环转换成一个 `Shape` 孔洞；
- `MultiPolygon` 中每个多边形各返回一个 `Shape`；
- 标签锚点优先使用 `feature` 的中心点，缺失时使用包围盒中心。

运行：`npx vitest run tests/map/geoGeometry.test.js`

预期：失败，因为 `geoGeometry.js` 尚不存在。

- [ ] **步骤 3：实现地图投影**

从 `three` 导入 `* as THREE`。使用 d3-geo 的 `geoMercator().fitExtent([[0, 0], [width, height]], geoJson)`，并返回一个包装函数，把投影后的屏幕坐标转换成以中心为原点的 Three.js X/Z 坐标：

~~~js
return ([longitude, latitude]) => {
  const point = projection([longitude, latitude]);
  if (!point) throw new Error('Unable to project coordinate');
  return new THREE.Vector2(point[0] - width / 2, -(point[1] - height / 2));
};
~~~

- [ ] **步骤 4：实现 Polygon 和 MultiPolygon 转换**

对每一个多边形：

1. 把第一个闭合环转换为 `THREE.Shape`。
2. 把后续环转换为 `THREE.Path` 孔洞。
3. 如果末尾坐标与首坐标重复，则跳过末尾坐标。
4. 拒绝少于三个不同点的环。
5. 保留 `MultiPolygon` 中的每一个多边形。

不要手工进行三角剖分，由 Three.js 的 `ExtrudeGeometry` 负责。

- [ ] **步骤 5：运行测试和构建**

运行：`npx vitest run tests/map/geoGeometry.test.js`

预期：通过。

运行：`npm run build`

预期：通过。

- [ ] **步骤 6：提交**

~~~bash
git add package.json package-lock.json src/map/geoGeometry.js tests/map/geoGeometry.test.js
git commit -m "feat: add GeoJSON geometry conversion"
~~~

---

### 任务 6：构建 ThreeMapRenderer

**文件：**
- 新建：`src/map/ThreeMapRenderer.js`
- 新建：`tests/map/rendererContract.test.js`
- 任务 8 通过后删除：`src/scene/CityScene.js`
- 任务 8 通过后删除：`src/scene/cityModel.js`

**接口：**
- 构造参数：`{ container, reducedMotion, onSelect, onCameraInteraction }`。
- 提供与异步流程无关的方法：`setScope(view)`、`setSelection(adcode)`、`focusRegion(adcode)`、`resetView()`、`getRegionScreenPoint(adcode)`、`getDiagnostics()`、`dispose()`。
- `view` 结构：`{ geoJson, regions: [{ adcode, temperature, color, height, selected }] }`。

- [ ] **步骤 1：先编写渲染器接口单元测试**

导出 `REQUIRED_RENDERER_METHODS`，并验证它严格等于：

~~~js
[
  'setScope',
  'setSelection',
  'focusRegion',
  'resetView',
  'getRegionScreenPoint',
  'getDiagnostics',
  'dispose'
]
~~~

还要测试 `normalizeRendererView(view)` 会拒绝重复行政区代码、业务地区在 GeoJSON 中不存在以及非有限高度值；GeoJSON 可以包含尚未进入基础版行政样例的额外要素。该校验必须保持为纯逻辑，不依赖 WebGL。

- [ ] **步骤 2：运行测试并确认先失败**

运行：`npx vitest run tests/map/rendererContract.test.js`

预期：失败，因为 `ThreeMapRenderer.js` 尚不存在。

- [ ] **步骤 3：实现场景生命周期**

构造函数必须：

- 创建一个 `THREE.Scene`、`PerspectiveCamera`、`WebGLRenderer`、`OrbitControls`、`Raycaster` 和地图 `Group`；
- 视口宽度不超过 760px 时像素比上限为 1.5，其他情况上限为 2；
- 移动端关闭阴影；
- 使用接近俯视的相机，并将 `maxPolarAngle` 设为 `Math.PI * 0.42`；
- 监听 `resize`、`pointerdown`、`pointerup`、`pointercancel` 和控制器 `start`；
- 用户手动操作相机时停止自动聚焦；
- 只有阻尼、相机动画、选择动画或明确重绘请求需要画面时才继续渲染。

- [ ] **步骤 4：实现 setScope**

`setScope` 必须：

1. 校验视图。
2. 释放上一组地图资源。
3. 为完整 `FeatureCollection` 创建一个投影。
4. 把每个 `feature` 转成一个或多个 `Shape`。
5. 使用 `depth: 0.25 + region.height` 和 `bevelEnabled: false` 创建 `ExtrudeGeometry`。
6. 业务视图中存在的地区使用 `region.color` 创建材质；GeoJSON 中额外存在但业务视图未接入的要素使用 `#62717d`、高度 0 和 `interactive: false`，只作为完整地图轮廓背景，不能虚构温度。
7. 给每个子网格设置 `userData.adcode` 和 `userData.interactive`。
8. 用 `Map<string, THREE.Mesh[]>` 保存网格。
9. 用 `LineSegments` 或 `EdgesGeometry` 添加独立的边界层。
10. 根据新地图边界调整相机。
11. 请求重绘。

- [ ] **步骤 5：实现选择和点击拾取**

`setSelection` 只能修改材质强调效果和 Y 轴偏移，不能重建全部几何。指针拾取忽略 `interactive: false` 的背景要素，再按行政区代码去重；移动距离不超过 8px 的点击只调用一次 `onSelect(adcode)`。`focusRegion` 为该地区全部网格计算 `Box3`，并开始可被用户中断的相机插值动画。

- [ ] **步骤 6：实现诊断信息和资源释放**

`getDiagnostics` 返回：

~~~js
{
  regionCount,
  meshCount,
  selectedAdcode,
  triangles: renderer.info.render.triangles,
  calls: renderer.info.render.calls,
  geometryCount: renderer.info.memory.geometries,
  textureCount: renderer.info.memory.textures
}
~~~

`dispose` 删除事件监听，释放控制器，递归释放几何和材质，释放渲染器，并清空容器。

- [ ] **步骤 7：运行专项测试和构建**

运行：`npx vitest run tests/map/rendererContract.test.js`

预期：通过。

运行：`npm run build`

预期：通过。

- [ ] **步骤 8：提交**

~~~bash
git add src/map/ThreeMapRenderer.js tests/map/rendererContract.test.js
git commit -m "feat: add Three.js administrative map renderer"
~~~

---

### 任务 7：添加原子导航状态

**文件：**
- 新建：`src/state/mapState.js`
- 新建：`tests/state/mapState.test.js`

**接口：**
- 提供：`createInitialMapState() -> MapState`。
- 提供：`reduceMapState(state, action) -> MapState`。
- 动作：`NAVIGATE_START`、`NAVIGATE_COMMIT`、`NAVIGATE_FAIL`、`SELECT_REGION`、`RESET`、`SET_CRUISE`。

- [ ] **步骤 1：先编写失败的状态归约测试**

测试：

- `NAVIGATE_START` 增加 `navigationId`、设置 `pendingPath`、停止巡游，并保留 `committedPath`。
- 只有 `action.navigationId` 等于 `state.navigationId` 时才应用 `NAVIGATE_COMMIT`。
- 过期的 `NAVIGATE_COMMIT` 和 `NAVIGATE_FAIL` 返回同一个状态对象。
- `NAVIGATE_FAIL` 清空 `pendingPath`，但保留 `committedPath` 和当前选择。
- `RESET` 返回 `['100000']`，清空选择和相机历史，并改变 `cruiseSessionId`。
- `SET_CRUISE` 每次都增加 `cruiseSessionId`，并按动作中的 `enabled` 设置 `cruiseEnabled`。

- [ ] **步骤 2：运行测试并确认先失败**

运行：`npx vitest run tests/state/mapState.test.js`

预期：失败，因为 `mapState.js` 尚不存在。

- [ ] **步骤 3：实现不可变状态转换**

初始状态：

~~~js
{
  committedPath: ['100000'],
  pendingPath: null,
  navigationId: 0,
  selectedAdcode: null,
  cameraHistory: [],
  focusReturnTarget: null,
  cruiseEnabled: false,
  cruiseSessionId: 0,
  error: null
}
~~~

`NAVIGATE_START` 接收 `targetPath` 和 `focusReturnTarget`。`NAVIGATE_COMMIT` 接收 `navigationId`、`path`、`selectedAdcode` 和 `cameraPose`。`NAVIGATE_FAIL` 接收 `navigationId`、`operation`、`targetAdcode` 和 `message`。`SET_CRUISE` 接收 `enabled`。所有数组和嵌套错误对象都必须是新值；过期动作不产生任何状态变化。

- [ ] **步骤 4：运行测试**

运行：`npx vitest run tests/state/mapState.test.js`

预期：通过。

运行：`npm run test:unit`

预期：全部单元测试通过。

- [ ] **步骤 5：提交**

~~~bash
git add src/state/mapState.js tests/state/mapState.test.js
git commit -m "feat: add atomic map navigation state"
~~~

---

### 任务 8：用温度地图纵向切片替换模拟城市仪表盘

**文件：**
- 新建：`src/app/createTemperatureMapApp.js`
- 新建：`src/ui/mapDashboard.js`
- 修改：`src/main.js`
- 修改：`src/styles.css`
- 修改：`index.html`
- 删除：`src/ui/dashboard.js`
- 删除：`src/state/metrics.js`
- 删除：`src/data/cityData.js`
- 删除：`src/scene/CityScene.js`
- 删除：`src/scene/cityModel.js`
- 删除：`tests/metrics.test.js`
- 删除：`tests/e2e/city-heatmap.spec.js`

**接口：**
- 输入：行政区树、固定天气样例、地图仓库和 `ThreeMapRenderer`。
- 提供：`createTemperatureMapApp({ root, tree, weatherByAdcode, mapRepository, rendererFactory }) -> { ready, destroy(), getDebugState() }`。
- 仪表盘回调：`onIntent({ type, adcode?, query?, targetPath? })`。

- [ ] **步骤 1：先添加失败的应用外壳浏览器测试**

创建 `tests/e2e/china-temperature-map.spec.js`：

~~~js
test('显示中国温度地图应用外壳', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#app')).toHaveAttribute('data-app-ready', 'true');
  await expect(page.getByRole('heading', { name: '中国实时温度地图' })).toBeVisible();
  await expect(page.getByLabel('行政区温度地图')).toBeVisible();
  await expect(page.getByTestId('data-provenance')).toHaveText('模型估算测试数据');
});
~~~

运行：`npm run test:e2e -- tests/e2e/china-temperature-map.spec.js --project=desktop`

预期：失败，因为当前页面仍然显示模拟城市。

- [ ] **步骤 2：实现 createTemperatureMapApp 编排**

控制器必须：

1. 创建初始状态和渲染器。
2. 通过 `mapRepository` 加载范围 100000。
3. 根据行政区树的直接子节点和固定天气样例构造可见地区视图模型。
4. 对每一个当前可见且非叶子的省、自治区、直辖市或特别行政区，使用其直接子节点记录计算温度，并把直接子节点总数作为 `totalSamples`；其他可见节点使用自己的记录。缺失记录必须保持缺失，不能虚构数据。
5. 调用 `renderer.setScope` 和 `renderDashboard`。
6. 提供 `ready Promise`，并且只有首个范围提交后才能设置 `root.dataset.appReady = 'true'`；首个范围加载失败时，先显示可见的启动错误，再拒绝 `ready`。
7. 选择地区时只更新 `selectedAdcode` 和详情。
8. 下钻时派发 `NAVIGATE_START`，使用 `AbortController` 加载目标范围，再派发匹配的 `COMMIT` 或 `FAIL`。
9. 忽略过期导航响应。
10. 加载中或失败时继续显示旧范围。
11. 每次人工操作都暂停巡游。
12. 通过 `getDebugState` 暴露只读调试状态。
13. 搜索时调用 `tree.search(query)`；选择搜索结果后进入目标的父级范围，原子提交路径，选择并聚焦目标节点。搜索叶子“天河区”时提交路径 `['100000', '440000', '440100']` 并选择 `440106`。
14. 启动巡游时按当前排名建立 `[最热地区, 最冷地区]` 队列；两者相同时只保留一个，每 3000ms 选择并聚焦下一个地区，不自动下钻。
15. 用户选择、下钻、搜索、返回、面包屑、重置、重试或手动操作相机时派发 `SET_CRUISE(false)` 并清除定时器；`prefers-reduced-motion: reduce` 时拒绝启动巡游；`destroy()` 必须终止请求和定时器并释放渲染器。

- [ ] **步骤 3：实现 mapDashboard**

渲染一个全屏应用外壳，包含：

- 紧凑顶栏：标题、固定样例数据标识、当前可见平均温度、最热、最冷、已加载地区数、有效覆盖率、刷新状态、搜索按钮、返回上级按钮、重置图标按钮和巡游开关；
- 面包屑按钮；
- `aria-label` 为“行政区温度地图”的场景容器；
- 固定七档温度图例和缺失数据色块；
- 桌面端右侧详情面板，以及移动端可折叠底部面板；
- 包含当前全部可见地区、可滚动的 DOM 行政区列表；
- 加载进度和只重试当前失败操作的按钮；
- 数据来源和计算口径说明。

固定样例数据标识使用 `data-testid="data-provenance"`，文字必须准确写成“模型估算测试数据”。数据来源说明根据当前地图来源显示“本地地图文件”或“合成测试地图”。

搜索按钮展开一个带可见标签“搜索省、市或区县”的输入框；输入后显示 `tree.search` 返回的完整行政路径列表，`Escape` 关闭并把焦点还给搜索按钮。巡游开关使用 `aria-pressed` 表达状态，减少动态效果模式下保持禁用并说明原因。加载、导航成功、选择变化和错误通过一个 `aria-live="polite"` 区域简短播报。

使用 Lucide 的 `createIcons`，只加载 `Search`、`RotateCcw`、`Play`、`Pause`、`ChevronLeft` 和 `MapPin`。每个纯图标按钮都必须有 `aria-label` 和 `title`，不允许卡片嵌套卡片。

- [ ] **步骤 4：替换 main.js**

`main.js` 只负责组装应用：

~~~js
import './styles.css';
import { createTemperatureMapApp } from './app/createTemperatureMapApp.js';
import { createAdministrativeTree } from './admin/administrativeTree.js';
import { administrativeFixture } from './data/fixtures/administrativeFixture.js';
import { mapFixtures } from './data/fixtures/mapFixtures.js';
import { weatherFixtureByAdcode } from './data/fixtures/weatherFixture.js';
import { createMapRepository } from './map/mapRepository.js';
import { ThreeMapRenderer } from './map/ThreeMapRenderer.js';

const root = document.querySelector('#app');
const tree = createAdministrativeTree(administrativeFixture);
const mapRepository = createMapRepository({ fixtures: mapFixtures });

const app = createTemperatureMapApp({
  root,
  tree,
  weatherByAdcode: weatherFixtureByAdcode,
  mapRepository,
  rendererFactory: (options) => new ThreeMapRenderer(options)
});

app.ready.catch((error) => {
  console.error('Temperature map startup failed', error);
});

window.__temperatureMapDebug = Object.freeze({
  getState: () => app.getDebugState()
});
~~~

- [ ] **步骤 5：替换视觉系统**

把 `index.html` 标题改成“中国实时温度地图”。

用以下规则替换模拟城市 CSS：

- 全视口场景，以及安静、以信息查看为主的界面；
- 混合色板：深色中性背景、青色交互色、绿/黄/橙/红温度色和白色文字；
- 圆角最大 8px；
- 顶栏、面包屑、图例、详情面板和地区列表使用稳定尺寸；
- 控件至少 44px；
- 移动端底部面板不高于 40dvh；
- 禁止渐变光球、嵌套卡片、负字间距和随视口缩放的字号；
- `prefers-reduced-motion` 开启时禁用相机插值和巡游。

保留 `.sr-only` 和清晰可见的键盘焦点样式。

- [ ] **步骤 6：删除废弃的模拟城市模块**

只有当所有导入都迁移到新模块后，才能删除“文件”中列出的五个旧城市模块和两个旧测试文件。使用 `rg` 验证没有遗留引用：

运行：`rg -n "CityScene|cityModel|cityData|getCitySummary|getDistrictMetric|timeSlots|3D 城市热力可视化" src tests`

预期：没有匹配项。

- [ ] **步骤 7：运行单元测试、构建和专项端到端测试**

运行：`npm run test:unit`

预期：通过。

运行：`npm run build`

预期：通过。

运行：`npm run test:e2e -- tests/e2e/china-temperature-map.spec.js --project=desktop`

预期：通过。

- [ ] **步骤 8：提交**

~~~bash
git add index.html src tests/e2e/china-temperature-map.spec.js
git commit -m "feat: replace city simulation with temperature map shell"
~~~

---

### 任务 9：覆盖下钻、移动端、画布像素和收尾验证

**文件：**
- 修改：`tests/e2e/china-temperature-map.spec.js`
- 修改：`playwright.config.js`
- 修改：`README.md`

**接口：**
- 使用：`window.__temperatureMapDebug.getState()`。
- 验证：有代表性的纵向切片行为和资源预算，不验证全国数据完整性。

- [ ] **步骤 1：先添加失败的完整流程测试**

添加以下测试：

- 全国视图选择广东并打开详情；
- 搜索天河区后进入广州范围、聚焦天河，并把焦点恢复到可见的天河入口；
- 下钻广东后显示广州；
- 下钻广州后显示天河，且天河不再提供继续下钻操作；
- 北京直接进入东城；
- 海南同一层同时显示海口、三亚和省直辖的文昌；
- 澳门是叶子节点；
- 面包屑返回上一个已经提交的范围；
- 自动巡游在最热和最冷地区之间切换，人工选择、搜索、返回和相机操作都会立即暂停巡游；
- 延迟返回的广东请求不能覆盖后来发起的北京导航；
- 干净检出的项目没有本机地图文件时，明确显示合成测试地图来源；
- 父范围使用本机地图文件后，缺失的子地图仍正确显示合成测试地图来源；
- DOM 行政区列表可以使用键盘操作；
- 搜索、面包屑和地区列表的焦点恢复正确，状态变化能通过 `aria-live` 读取；
- 画布截图中采样到的 RGB 颜色超过 16 种；
- 所有可见普通控件都至少为 44px；
- 375px、768px 和 1440px 视口都没有横向溢出。

任务 4 的地图仓库单元测试继续作为本机地图来源的自动化证明。最终本机视觉检查时，按任务 4 的说明放置被忽略的 `100000.json`，确认界面显示“本地地图文件”；干净检出的端到端测试不能依赖这个被忽略文件。

- [ ] **步骤 2：添加精确视口项目**

保留 1440 × 920 桌面端和 Pixel 5 移动端，再添加：

~~~js
{
  name: 'tablet',
  use: { viewport: { width: 768, height: 1024 } }
},
{
  name: 'narrow-mobile',
  use: { viewport: { width: 375, height: 812 } }
}
~~~

- [ ] **步骤 3：运行端到端测试并修复纵向切片问题**

运行：`npm run test:e2e -- tests/e2e/china-temperature-map.spec.js`

预期：桌面端、移动端、平板和窄屏移动端项目全部通过。

- [ ] **步骤 4：运行完整验证套件**

运行：`npm test`

预期：全部单元测试通过，生产构建退出码为 0，全部端到端测试项目通过。

运行：`git diff --check`

预期：没有空白字符错误。

- [ ] **步骤 5：更新 README**

文档必须说明：

- `npm install`、`npm run dev`、`npm test` 的使用方法；
- 应用当前使用可重复的固定天气样例；
- `public/maps/local-only` 是可选目录且被 Git 忽略；
- 当前里程碑只是有代表性的纵向切片，不代表全国数据已经完整；
- 后续计划是全国数据、实时天气和发布加固。

- [ ] **步骤 6：提交**

~~~bash
git add playwright.config.js tests/e2e/china-temperature-map.spec.js README.md
git commit -m "test: cover temperature map vertical slice"
~~~

---

## 最终验证门禁

- [ ] 运行 `npm test`，记录通过的测试数量。
- [ ] 单独运行 `npm run build`，记录生产包大小。
- [ ] 运行 `git status --short`，确认只有计划内的实施改动。
- [ ] 运行 `rg -n "test\\.(only|skip)" tests`，确认没有遗留聚焦测试或未经说明的跳过测试。
- [ ] 检查桌面端、平板和窄屏移动端 Playwright 截图，确认没有黑屏、控件裁切、面板重叠或标签无法阅读。
- [ ] 确认 `public/maps/local-only/100000.json` 仍被忽略，且不出现在 `git diff` 中。
- [ ] 确认页面明确显示“模型估算测试数据”，不声称是实时观测值。
- [ ] 确认 README 和界面没有声称全国数据完整或已满足公开发布合规要求。
- [ ] 开始全国数据计划前发起代码审核。
