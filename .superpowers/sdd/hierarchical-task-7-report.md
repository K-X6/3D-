# 层级温度地图任务 7 报告

## 状态

完成。任务 7 的端到端、可访问性和视觉回归覆盖已收口；提交信息为 `test: cover map-style administrative drilldown`。

## 改动

- `ThreeMapRenderer.getDiagnostics()` 只读暴露 `baseRegionDepth: 0.18` 与 `selectedOffset: 0.22`，不返回 Three.js 对象、材质或可变数组。
- 新增“先选择、再下钻”全国 -> 广东 -> 广州 -> 天河完整流程，以及天河终端节点和 `31.2°C` 详情断言。
- 加载广东期间验证已提交范围仍是全国、状态区说明目标地区、巡游禁用，并对隔离 canvas 截图验证超过 500 个非背景地图像素。
- 四尺寸（375x812、393x852、768x1024、1440x920）验证无横向溢出、canvas 等于视口宽、天气字段不溢出、可见控件至少 44px、隔离 canvas 非黑。
- 修复详情折叠态：温度图例此前仍按详情展开高度定位，覆盖 canvas 中心；现在使用 `is-detail-collapsed` 将其置于 48px 详情摘要上方，canvas 中心重新接收指针命中。
- 将启动失败重试的双帧同步替换掉固定 `waitForTimeout(100)`。

## 测试矩阵

| 验证 | 结果 |
| --- | --- |
| 任务专项 `node scripts/run-e2e.mjs tests/e2e/china-temperature-map.spec.js` | 112 passed，4 个 Playwright 项目，无 pageerror |
| 全部单元 `npm.cmd run test:unit` | 13 files passed，101 tests passed |
| 构建 `npm.cmd run build` | 通过；生产地图边界已验证 |
| 生产 E2E `npm.cmd run test:e2e:production` | 1 passed（desktop） |
| 全套 E2E `npm.cmd run test:e2e` | 112 passed，4 skipped（非生产模式下生产门禁按配置跳过） |

## 截图与像素证据

- `captureIsolatedCanvasMetrics()` 对真实 canvas 截图进行 RGB 像素分析；初始地图、加载中的全国地图和四尺寸地图都断言 `nonBackgroundPixels > 500`。
- 初始地图额外断言颜色数超过 16、温度色族像素超过自适应最小值；全套专项 E2E 在 desktop、mobile、tablet、narrow-mobile 均通过。
- 手机详情折叠后，`elementFromPoint(canvas center)` 断言命中 `CANVAS`。修复前四项目一致命中温度图例的 `H2`，修复后四项目通过。

## 自审

- 覆盖全国 -> 省/市 -> 区县、先选后钻、叶子终止、失败保留与键盘重试、用户模式不使用 fixture、详情完整与缺失字段、键盘焦点及 aria-live。
- 新增诊断仅含数值和既有标量，没有泄露渲染器内部引用。
- `git diff --check` 无空白错误；未回退既有改动。

## 关注点

- Vite 仍报告压缩后主 JavaScript chunk 为 579.18 kB，属于既有性能警告，不影响本任务验收。
- Windows 工作区的 Git 行尾提示（LF 将转换为 CRLF）为环境提示，未产生额外文件改动。
