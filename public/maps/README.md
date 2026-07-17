# 地图数据发布边界

当前没有已获准发布的地图包：`src/data/publishedMapManifest.js` 为空，生产构建在缺少已审核地图时失败关闭。产品地图不得以开发地图、合成 fixture 或未审核边界代替。

未来的正式 GeoJSON 只能放在 `public/maps/published/`，并且每个条目都必须先进入 `publishedMapManifest`，记录行政范围、父级、层级、来源、许可证、坐标系、审核状态、版本和校验和。发布前必须通过 `npm.cmd run audit:maps -- --require-complete`，并在全国行政索引上完成覆盖审计；在两项门禁都通过前，不能宣称全国行政地图完整。

`.local/maps/` 下的未审核开发数据目录仅供本机 Vite 开发服务器读取；它被 Git 忽略，也不会进入生产产物。`public/maps/` 中的本地占位路径同样保持忽略，防止未审核文件被意外纳入仓库或发布包；精确的开发路径见项目根目录 README。

`?fixtures=1` 只用于本机开发和自动化测试。它启用 `src/data/fixtures/mapFixtures.js` 与 fixture 清单中的合成几何，不能表示中国真实行政边界；生产运行时忽略这个查询参数并拒绝 fixture 回退。

使用 `npm.cmd run audit:maps` 生成当前清单的缺失和不合规范围报告。该报告是补齐全国行政索引与合规 GeoJSON 数据包的依据，不能用关闭严格模式掩盖缺口。
