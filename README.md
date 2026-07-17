# 中国 3D 温度地图

这是一个基于 Vite、Three.js 和 d3-geo 的分层行政区温度地图。当前阶段完成了地图式下钻引擎、地图包校验和生产边界；它不是全国实时、完整行政地图的发布版本。

## 使用方式

用户先点击一个地区以查看详情，再点击“进入下一级”加载其子级行政区；单击地区本身不会立即下钻。温度由板块颜色表达，所有未选中板块保持统一的低矮厚度，选中板块只会轻微抬高，不能把地图理解为温度柱状图。

## 安装、开发与验证

需要 Node.js 18 或更高版本。

```bash
npm install
npm run dev
npm test
npm.cmd run test:e2e:production
```

`npm test` 依次运行全部 Vitest 单元测试、生产构建以及 desktop、tablet、mobile 和 narrow-mobile Playwright 项目。`npm.cmd run test:e2e:production` 会在生产预览包上额外验证正式地图边界。

`?fixtures=1` 仅支持本机 Vite 开发和自动化测试：它启用仓库内的合成地图 fixture，以便测试可重复。生产构建不会启用它，也不会回退到 fixture。

## 当前交付边界

天气面板使用固定的“模型估算测试数据”，用于稳定开发和自动化测试；实时天气 API 尚未接入，页面中的数值不是实时观测值。

用户可在本机开发服务器中放置来源尚待核实的 GeoJSON 到 `.local/maps/local-only/`。这些文件只由开发服务器读取，已被 Git 忽略，绝不能作为发布地图或提交到仓库。`?fixtures=1` 对应的 `src/data/fixtures/` 也仅是合成测试几何，不是中国合规行政边界。

当前正式 `publishedMapManifest` 没有获准发布的地图条目，因此生产构建会在缺少已审核地图时失败关闭。后续的发布数据只能放入 `public/maps/published/`，并在清单中记录来源、许可证、坐标系、审核状态和校验和；详细准入要求见 [地图数据发布边界](public/maps/README.md)。

目前缺失的合规范围不是一个模糊的待办项：请运行 [`npm.cmd run audit:maps`](scripts/audit-map-package.mjs) 查看清单、几何与缺失范围的逐条报告，并运行 `npm.cmd run audit:maps -- --require-complete` 作为严格门禁。只有未来全国行政索引也通过覆盖审计，且严格门禁退出成功，才可以声称全国行政地图数据完整。

## 当前代表性范围

开发和测试的代表性纵向切片覆盖以下路径及特殊层级：

- 广东省 → 广州市 → 天河区；
- 北京市 → 东城区；
- 海南省同层的海口市、三亚市和省直辖文昌市；
- 香港、澳门和台湾的基础路由，其中澳门当前为叶子节点。

这些切片用于验证交互和数据契约，不代表全国行政区、边界、天气数据或发布许可已经完整。
