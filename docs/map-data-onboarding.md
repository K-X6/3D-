## 强制发布资格

正式地图条目的批准目录固定为 `public/maps/published/`，其清单 `path` 必须为 `/maps/published/...`，且 `mode` 必须为 `published`。只有同时满足这些条件并设置 `publishable: true` 的条目才具备发布资格。

`source`、`license`、`version`、`crs` 和 `checksum` 必须记录实际、可核验的信息，不能使用 `unverified`、`test`、`synthetic`、fixture、placeholder、example、sample 或 mock 等占位语义。未满足任一条件的条目会被审计报告为 `unapproved-publication`；`publishable: false` 的条目还会保留 `not-publishable`。

# 地图数据入库说明

## 数据来源

每个待入库的地图数据包都必须记录以下元数据：

- 数据提供者
- 原始数据地址
- 数据许可
- 行政冻结日
- 坐标系
- 校验和

这些信息应写入地图清单对应范围的 `source`、`path`、`license`、冻结日记录、`crs` 和 `checksum` 字段，便于审计和追溯。

## 暂存未核实数据

尚未完成来源、许可、坐标系和几何核验的数据只能放在 `.local/maps/local-only/`。该目录由本机 Vite 开发服务器读取、继续被 Git 忽略，不作为正式发布地图数据包。`public/maps/local-only/` 也保持忽略，避免未审核文件被意外纳入仓库或生产产物。

## 发布数据

只有完成来源与几何审计、并获得后续批准的数据，才能放入批准的正式地图目录。入库后，必须把地图清单中对应范围的 `publishable` 改为 `true`，并确保清单元数据完整、覆盖范围为 `exact`。

## 审计命令

提交或发布前执行：

```powershell
npm.cmd run audit:maps -- --require-complete
```

普通审计会列出当前清单中的缺失文件、不可发布范围和无效地图；严格模式在审计未通过时返回非零退出码。

## 完整性声明

在严格审计通过前，不能声称全国地图数据完整。当前清单尚未覆盖全国行政索引的所有范围时，应先扩充清单和对应数据，再重新执行严格审计。
