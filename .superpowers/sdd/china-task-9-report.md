# 中国温度地图基础方案 Task 9 实施报告

日期：2026-07-17
起点提交：`f1401e103e71a8f40e54b1190485091ec4e1e198`

## 实施范围

- 扩展 `tests/e2e/china-temperature-map.spec.js`，覆盖代表性纵向切片、巡游暂停、异步竞态、地图来源、键盘与焦点、canvas 像素、44px 控件和响应式溢出。
- 在 `playwright.config.js` 保留 desktop/mobile，并新增 tablet `768x1024` 与 narrow-mobile `375x812`。
- 将 `README.md` 更新为中国温度地图的中文安装、开发、测试、数据边界、本地可选地图与后续计划说明。
- 测试未发现需要修改 `src` 的真实产品缺陷，因此没有产品源码改动。

## TDD：RED

1. 先只修改 E2E 规格，运行：

   ```text
   npm.cmd run test:e2e -- tests/e2e/china-temperature-map.spec.js
   ```

   结果：desktop/mobile 共 34 次执行，`33 passed, 1 failed`。失败位于 mobile 的相机交互暂停巡游断言：期望 `cruiseEnabled === false`，实际持续为 `true`。

2. 加入 `document.elementFromPoint` 诊断后仅运行失败项目：

   ```text
   npm.cmd run test:e2e -- tests/e2e/china-temperature-map.spec.js --project=mobile --grep "巡游切换"
   ```

   结果：`1 failed`，明确证明 mobile 视口下测试使用的 canvas 几何中心实际命中 overlay 内的 `SPAN`，没有把事件发送给 `OrbitControls`。desktop 中心没有被 overlay 覆盖，因此此前通过。根因是测试坐标，不是产品暂停逻辑。

## TDD：GREEN

- 最小调整：测试在 canvas 范围内查找起点和拖动终点均由 canvas 命中的可操作区域，再执行真实指针拖动。
- mobile 失败用例重跑：`1 passed (5.5s)`。
- desktop/mobile 专项重跑：`34 passed (14.0s)`。
- 加入四项目配置后专项重跑：`68 passed (17.6s)`。

## 覆盖结果

- 全国选择广东后，详情、列表选中状态和调试状态一致。
- 搜索“天河区”进入广州 scope，选中天河并恢复到可见列表入口焦点。
- 广东到广州、广州到天河逐层下钻，天河无继续下钻入口。
- 北京直接显示东城区；海南同层显示海口、三亚、文昌；澳门为叶子。
- 面包屑显示已提交路径，返回后恢复触发入口焦点。
- 巡游按最热海南、最冷北京切换；选择、搜索、返回和相机拖动均暂停。
- 延迟广东响应在随后北京导航提交后不能覆盖当前 scope。
- clean checkout 路径固定拦截本地全国地图为 404，并显示“合成测试地图”。
- 本地父地图用路由返回 200，缺失广东子地图返回 404，来源从“本地地图文件”切换为“合成测试地图”。
- DOM 地区列表支持 Space 选择和 Enter 下钻。
- 搜索框、地区列表、面包屑焦点正确；唯一 `aria-live` 节点跨重渲染保持连接和稳定。
- canvas 截图解码后抽样 RGB 种类大于 16。
- 所有可见 `button`、`input`、`summary` 点击区域均至少 `44x44`。
- `375x812`、`768x1024`、`1440x920` 无横向溢出。

## 完整验证

### npm test

首次在默认沙箱运行时，Vitest 配置加载被 esbuild 的文件系统权限拒绝：`Cannot read directory "../../../..": Access is denied.`。按任务约定提升权限后重跑：

- Vitest：7 个测试文件，`60 passed (60)`。
- Vite 生产构建：成功。
- Playwright：四项目 `68 passed (18.4s)`。

### 单独构建

```text
npm.cmd run build
```

结果：退出码 0，1892 个模块完成转换，耗时 1.40s。

- `dist/index.html`：0.40 kB，gzip 0.30 kB。
- `dist/assets/index-BZr3tzAr.css`：12.19 kB，gzip 3.25 kB。
- `dist/assets/index-wuNdPg7q.js`：572.54 kB，gzip 153.05 kB。
- 保留 Vite 的单 chunk 大于 500 kB 警告；gzip 后首屏应用代码仍低于设计中的 1.5 MB 参考预算。

### 视觉检查

使用临时 Playwright 视觉规格生成并检查 desktop、tablet、narrow-mobile 截图。为避免预期地图 404 被浏览器记录为 console error，视觉规格对全国地图返回仓库合成 GeoJSON 的 200 响应；重跑结果 `3 passed (1.3s)`。

逐张确认：3D 地图非黑屏，顶部操作、面包屑、图例与详情没有不连贯重叠，控件和文字无裁切；375px 下图例与底部详情之间保留间隔。临时规格和截图随后已清理。

### 仓库门禁

- `git diff --check`：无空白字符错误；仅提示 Windows 下 LF 将转换为 CRLF。
- `rg -n "test\\.(only|skip)" tests`：无匹配。
- `git check-ignore -v public/maps/local-only/100000.json`：由 `.gitignore:7` 忽略。
- `git ls-files -- public/maps/local-only/100000.json`：无输出，文件未被跟踪。
- Chromium 生成的根目录 `debug.log` 已删除。
- 页面和 README 均明确使用“模型估算测试数据”，没有声称全国数据完整或已满足公开发布合规要求。

## 剩余风险

- 当前自动化只验证代表性 fixture 纵向切片，不验证未来全国全量行政与地图数据的完整性。
- 浏览器自动化以 Chromium 项目为主；移动 Safari、移动 Chrome、最新版 Edge/Chrome 的真实设备冒烟仍属于发布前工作。
- 生产构建仍有单个 JS chunk 超过 500 kB 的 Vite 警告，后续全国数据和实时 API 工作前可评估代码分割。

---

## Task 9 独立审查修复

独立审查指出三项 Important 测试缺口和一项 Minor 覆盖不足：canvas 截图会包含界面覆盖层、延迟响应测试只证明了请求取消、Escape 关闭搜索后的焦点没有明确断言，以及 44px 检查只覆盖单一状态。

### 修复内容

- canvas 截图前隐藏 `.dashboard-layer` 并等待两个渲染帧，只分析隔离后的 WebGL 画布；同时检查 RGB 种类、显著偏离背景色的地图像素数量，以及与温度色带接近的像素数量。
- 在页面启动前包装 `fetch`，让广东地图请求忽略被取消的 signal，并在北京导航已经提交后才真正完成旧响应；随后验证路径、scope、地区列表仍保持北京。
- Escape 关闭搜索后验证搜索区域消失、搜索按钮获得焦点、稳定的 `aria-live` 播报“地区搜索已关闭。”。
- 提取 44px 控件检查，在首屏、搜索结果、广州区县层级和启动错误四种状态执行；仅测量当前真实可见且未被祖先裁切的控件，并输出可诊断标签和尺寸。

### RED / GREEN 证据

- 临时移除 `navigationId` 过期响应保护后，竞态测试按预期失败：北京提交后 `currentScope.adcode` 被旧广东响应改为 `440000`；恢复保护后同一用例通过。
- 临时给 canvas 应用 `brightness(0)` 模拟全黑画面后，像素分析得到 `uniqueRgbCount: 1`、地图像素和温度色像素均为 0，测试按预期失败；恢复正常渲染后通过。
- 四项聚焦用例在 desktop 首轮发现滚动列表底部的部分裁切控件误报；调整为只测未裁切控件后 desktop `4/4` 通过，四项目 `16/16` 通过。

### 完整复验

- `npm.cmd test`：Vitest `60/60`、生产构建成功、Playwright 四项目 `68/68`。
- 构建产物仍为约 572.54 kB JS、gzip 153.05 kB；仅保留 Vite 的 500 kB chunk 非阻塞警告。
- `git diff --check` 无空白字符错误，`test.only/test.skip` 无匹配，Chromium 生成的 `debug.log` 已清理。
